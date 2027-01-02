package com.goreecloud.contacts.dav

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.util.UUID

/** Another part of the app signed out, so what this one was doing has no owner any more. */
class LeftHere:IllegalStateException("Contacts was signed out.")
enum class Waits{NO,SAVE,SENT,DELETE}
data class Clash(val raw:String,val etag:String)
/**
 * One contact on this device.
 * [etag] the version at DAV that [raw] is based on, or null while DAV does not have the contact
 * [base] what DAV had at that version, while something waits; the middle of a merge
 * [waits] SAVE and DELETE wait to be sent. SENT: DAV took it, and its own version is read next
 * [clash] DAV has another change of the same detail, and a person has to choose
 * [refused] why DAV did not take it. It is not sent again until it is changed
 * [tried] what was last sent, in case the answer got lost
 */
data class Entry(val href:String,val raw:String,val etag:String?=null,val base:String?=null,val waits:Waits=Waits.NO,val at:Long=0,val clash:Clash?=null,val refused:String?=null,val tried:String?=null){
    val book get()=href.substring(0,href.lastIndexOf('/')+1)
    /** As text and lengths, so that it can be locked as one piece. */
    fun pack():ByteArray=Pack.write{text(href);text(raw);maybe(etag);maybe(base);writeByte(waits.ordinal);writeLong(at);maybe(clash?.raw);maybe(clash?.etag);maybe(refused);maybe(tried)}
    companion object{
        fun unpack(bytes:ByteArray)=Pack.read(bytes){
            val href=text();val raw=text();val etag=maybe();val base=maybe();val waits=Waits.entries[readUnsignedByte()];val at=readLong();val r=maybe();val e=maybe()
            Entry(href,raw,etag,base,waits,at,if(r!=null&&e!=null)Clash(r,e) else null,maybe(),maybe())
        }
    }
}
/** [server] and [user] are empty for somebody who uses Contacts without an account. */
data class Account(val id:String,val server:String="",val user:String=""){val synced get()=server.isNotEmpty()}
/** [last] when this device and DAV last had the same. [auto] syncing by itself. [told] the warning that there is only one copy was given. */
data class Meta(val account:Account?=null,val books:List<Book> = emptyList(),val last:Long=0,val auto:Boolean=true,val told:Boolean=false){
    fun pack():ByteArray=Pack.write{
        writeBoolean(account!=null);account?.let{text(it.id);text(it.server);text(it.user)}
        writeInt(books.size);books.forEach{text(it.href);text(it.name);writeBoolean(it.writable)}
        writeLong(last);writeBoolean(auto);writeBoolean(told)
    }
    companion object{
        fun unpack(bytes:ByteArray)=Pack.read(bytes){Meta(if(readBoolean())Account(text(),text(),text()) else null,List(readInt()){Book(text(),text(),readBoolean())},readLong(),readBoolean(),readBoolean())}
    }
}
private object Pack {
    fun write(what:DataOutputStream.()->Unit):ByteArray=ByteArrayOutputStream().also{out->DataOutputStream(out).use{it.writeByte(1);it.what()}}.toByteArray()
    fun <T> read(bytes:ByteArray,what:DataInputStream.()->T):T=DataInputStream(ByteArrayInputStream(bytes)).use{require(it.readUnsignedByte()==1){"Unknown storage version."};it.what()}
}
private fun DataOutputStream.text(s:String){val b=s.toByteArray(Charsets.UTF_8);writeInt(b.size);write(b)}
private fun DataOutputStream.maybe(s:String?){writeBoolean(s!=null);if(s!=null)text(s)}
private fun DataInputStream.text():String{val n=readInt();require(n in 0..available()){"Damaged storage."};return ByteArray(n).also(::readFully).toString(Charsets.UTF_8)}
private fun DataInputStream.maybe():String?=if(readBoolean())text() else null

/** Where the contacts of this device lie. A write is done completely or not at all. */
interface Vault {
    val kept:Boolean
    fun read():Pair<Meta,List<Entry>>
    fun write(meta:Meta?,put:List<Entry>,gone:List<String>)
    fun wipe()
}
/** Nothing stays on the device. For a phone that is not one's own, and for tests. */
class MemoryVault:Vault {
    private var meta=Meta();private val entries=LinkedHashMap<String,Entry>()
    override val kept=false
    override fun read()=meta to entries.values.toList()
    override fun write(meta:Meta?,put:List<Entry>,gone:List<String>){if(meta!=null)this.meta=meta;gone.forEach(entries::remove);put.forEach{entries[it.href]=it}}
    override fun wipe(){meta=Meta();entries.clear()}
}

/** A contact as the screens see it. [card] has the version at DAV as its etag, or "here" while DAV does not have it. */
data class Shown(val card:Card,val waits:Boolean,val clash:Boolean,val refused:String?,val readOnly:Boolean,val at:Long)
/** What a change became: where it is now, or what has to be chosen first. Then nothing was saved. */
data class Saved(val href:String?,val choice:Merged?)

/** The contacts on this device. Every change is written here first and waits until DAV has it. The same rules as ledger.js of the web app. */
class Ledger(private val vault:Vault) {
    /** What becomes of the ledger: [put] is added or replaced, [gone] is removed, [meta] is replaced. */
    class Turn<T>(val result:T,val put:List<Entry> = emptyList(),val gone:List<String> = emptyList(),val meta:Meta?=null)
    var meta:Meta;private set
    private val map=LinkedHashMap<String,Entry>()
    private var parsed=emptyMap<String,Card>()
    @Volatile var onChange:(()->Unit)?=null
    val kept get()=vault.kept
    init{val (m,all)=vault.read();meta=m;all.forEach{map[it.href]=it}}

    /**
     * The only way to change something. [work] looks at what is here now and says what becomes of it. One after the other, and only
     * seen on the screen once it is written. [account] names the owner that the work was started for.
     */
    fun <T> turn(account:String?=null,work:(Map<String,Entry>)->Turn<T>):T {
        val t=synchronized(this){
            if(account!=null&&meta.account?.id!=account)throw LeftHere()
            val t=work(map)
            if(t.put.isEmpty()&&t.gone.isEmpty()&&t.meta==null)return t.result
            vault.write(t.meta,t.put,t.gone)
            t.meta?.let{meta=it};t.gone.forEach(map::remove);t.put.forEach{map[it.href]=it};t
        }
        onChange?.invoke();return t.result
    }
    fun note(change:(Meta)->Meta)=turn{Turn(Unit,meta=change(meta))}
    fun entry(href:String)=synchronized(this){map[href]}
    fun entries()=synchronized(this){map.values.toList()}
    fun waiting()=entries().filter{it.waits==Waits.SAVE||it.waits==Waits.DELETE}
    fun shown():List<Shown> {
        val (all,books)=synchronized(this){map.values.toList() to meta.books}
        val writable=books.associate{it.href to it.writable};val before=parsed;val seen=HashMap<String,Card>()
        val out=all.filter{it.waits!=Waits.DELETE}.map{e->
            val tag=e.etag?:"\"here\""
            val card=before[e.href]?.takeIf{it.raw==e.raw}?.let{if(it.etag==tag)it else it.copy(etag=tag)}?:Cards.parse(e.raw,e.href,tag);seen[e.href]=card
            Shown(card,e.waits==Waits.SAVE,e.clash!=null,e.refused,writable[e.book]==false,e.at)
        }
        parsed=seen;return out
    }

    /**
     * [old] is the contact as it was when somebody began to change it. If it changed meanwhile, both changes are put together.
     * [file] a name for the address, so that the same import on two devices meets in one place instead of standing there twice.
     */
    private fun change(now:Map<String,Entry>,book:String,raw:String,old:Card?,take:Map<String,Take>,file:String?):Pair<Entry?,Merged?> {
        fun fresh()=Entry(book+(file?:(UUID.randomUUID().toString()+".vcf")),raw,waits=Waits.SAVE,at=System.currentTimeMillis())
        if(old==null){
            val uid=Cards.values(raw,"UID").firstOrNull();require(!uid.isNullOrBlank()){"This contact has no identifier."}
            require(now.values.none{it.book==book&&it.waits!=Waits.DELETE&&Cards.values(it.raw,"UID").firstOrNull()==uid}){"This contact is already in the address book."}
            require(file==null||book+file !in now){"This contact is being deleted at the moment. Try again when that is done."}
            return fresh() to null
        }
        // Deleted elsewhere while it was being changed here: the change wins, and the contact comes back.
        val e=now[old.href]?.takeIf{it.waits!=Waits.DELETE}?:return fresh() to null
        var next=raw
        if(e.raw!=old.raw&&!Merge.same(e.raw,old.raw)){val m=Merge.merge(old.raw,raw,e.raw,take);next=m.raw?:return null to m}
        return e.copy(raw=next,base=if(e.waits==Waits.SAVE)e.base else e.raw,waits=Waits.SAVE,at=System.currentTimeMillis(),refused=null) to null
    }
    fun save(book:String,raw:String,old:Card?,take:Map<String,Take> = emptyMap(),file:String?=null):Saved=turn{now->
        val (e,open)=change(now,book,raw,old,take,file)
        if(e==null)Turn(Saved(null,open)) else Turn(Saved(e.href,null),listOf(e))
    }
    class Change(val book:String,val raw:String,val old:Card?,val file:String?=null)
    /** All of them or none. */
    fun saveAll(changes:List<Change>)=turn{now->
        val seen=LinkedHashMap(now)
        Turn(Unit,changes.map{c->requireNotNull(change(seen,c.book,c.raw,c.old,emptyMap(),c.file).first){"A contact changed meanwhile. Look at it and try again."}.also{seen[it.href]=it}})
    }
    fun remove(old:Card)=turn{now->
        val e=now[old.href]
        when{
            e==null->Turn(Unit)
            e.etag==null&&e.tried==null->Turn(Unit,gone=listOf(e.href))
            else->Turn(Unit,listOf(e.copy(base=if(e.waits==Waits.SAVE)e.base?:e.tried else e.raw,waits=Waits.DELETE,at=System.currentTimeMillis(),clash=null,refused=null)))
        }
    }
    /** What a person has to choose, when the same detail was changed in two places. */
    fun choices(href:String):Merged?=entry(href)?.let{e->e.clash?.let{Merge.merge(e.base.orEmpty(),e.raw,it.raw)}}
    fun choose(href:String,take:Map<String,Take>)=turn{now->
        val e=now[href];val c=e?.clash?:return@turn Turn(Unit)
        val raw=requireNotNull(Merge.merge(e.base.orEmpty(),e.raw,c.raw,take).raw){"Choose one for every detail."}
        Turn(Unit,listOf(e.copy(raw=raw,base=c.raw,etag=c.etag,waits=if(Merge.same(raw,c.raw))Waits.NO else Waits.SAVE,clash=null,at=System.currentTimeMillis())))
    }
    fun keepBoth(href:String)=turn{now->
        val e=now[href];val c=e?.clash?:return@turn Turn(Unit)
        Turn(Unit,listOf(Entry(href,c.raw,c.etag),Entry(e.book+UUID.randomUUID()+".vcf",Merge.asNew(e.raw),waits=Waits.SAVE,at=System.currentTimeMillis())))
    }
    fun wipe(){synchronized(this){vault.wipe();meta=Meta();map.clear();parsed=emptyMap()};onChange?.invoke()}
    companion object{const val HERE="/this-device/contacts/"}
}
