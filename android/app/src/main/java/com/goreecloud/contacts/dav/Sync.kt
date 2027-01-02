package com.goreecloud.contacts.dav

/** DAV as syncing needs it. [lost] in [NotAnswering]: not even the way there works, so it is the connection and not DAV. */
interface Remote {
    val serverOrigin:String
    /** Ends what is under way, so that it can be asked again. */
    fun stop()
    fun books():List<Book>
    /** The version and the size of every contact in one address book. */
    fun versions(book:String):Map<String,Version>
    /** The contacts themselves, part by part. Null for one that was deleted in between. */
    fun cards(wanted:Map<String,Version>):Sequence<Map<String,Clash?>>
    /** Without a version the contact must be new to DAV. With one, DAV refuses when it has another. */
    fun write(href:String,raw:String,etag:String?)
    fun remove(href:String,etag:String)
}
data class Version(val etag:String,val size:Long)
/** DAV, or the way to it, is silent. That says nothing about the contacts. */
class NotAnswering(text:String,val lost:Boolean=false,cause:Throwable?=null):java.io.IOException(text,cause)
/** The password is wrong or was withdrawn. Nothing on this device is lost by that. */
class SignedOut:IllegalStateException("GoreeCloud DAV did not accept the sign-in. Check your username and device password.")
/** DAV understood and said no. Asking again would not help, so it is not repeated by itself. */
class Refused(text:String):IllegalStateException(text)

/**
 * Brings this device and GoreeCloud DAV to the same contacts. Reads first, then puts together, then sends.
 * A change is only ever sent with the version it is based on, so DAV refuses it when somebody was faster, and nothing is overwritten
 * in silence. The same rules as sync.js of the web app.
 */
object Sync {
    private const val ROUNDS=5
    private const val MANY_GONE=5
    private fun bookOf(h:String)=h.substring(0,h.lastIndexOf('/')+1)

    /** What a contact becomes here when DAV says what it has. Null when it is gone. */
    fun meet(href:String,e:Entry?,theirs:Clash?):Entry? {
        if(theirs==null)
            // Deleted elsewhere, but changed here: the change wins, and DAV gets the contact again.
            return e?.takeIf{it.waits==Waits.SAVE}?.copy(etag=null,base=null,clash=null,tried=null)
        val plain=Entry(href,theirs.raw,theirs.etag)
        if(e==null||e.waits==Waits.NO||e.waits==Waits.SENT)return plain
        val arrived=e.tried!=null&&Merge.same(theirs.raw,e.tried)
        // Changed elsewhere after it was deleted here: nothing is lost, it stays.
        if(e.waits==Waits.DELETE)return if(arrived||Merge.same(theirs.raw,e.base.orEmpty()))e.copy(etag=theirs.etag,base=theirs.raw) else plain
        if(Merge.same(theirs.raw,e.raw))return plain
        // What was sent earlier did arrive, although the answer got lost.
        val base=if(arrived)theirs.raw else e.base
        if(base!=null&&Merge.same(theirs.raw,base))return e.copy(etag=theirs.etag,base=theirs.raw,clash=null,tried=null)
        val raw=Merge.merge(base.orEmpty(),e.raw,theirs.raw).raw?:return e.copy(clash=theirs,tried=null)
        return if(Merge.same(raw,theirs.raw))plain else e.copy(raw=raw,base=theirs.raw,etag=theirs.etag,clash=null,tried=null,refused=null)
    }

    private fun pull(ledger:Ledger,owner:String?,dav:Remote,tell:(Int,Int)->Unit) {
        val books=dav.books()
        val had=ledger.entries().filter{it.etag!=null}.groupingBy{it.book}.eachCount()
        fun suspicious():Nothing=error("GoreeCloud DAV says that your contacts are all gone. That may be a fault, so Contacts keeps them here and changes nothing. Look in DAV first.")
        if(books.isEmpty()&&had.values.sum()>=MANY_GONE)suspicious()
        val there=HashSet<String>();val wanted=LinkedHashMap<String,Version>()
        for(b in books){
            val versions=dav.versions(b.href)
            if(versions.isEmpty()&&(had[b.href]?:0)>=MANY_GONE)suspicious()
            for((href,v) in versions){there.add(href);val e=ledger.entry(href);if(e==null||(e.clash?.etag?:e.etag)!=v.etag||e.waits==Waits.SENT)wanted[href]=v}
        }
        var done=0;tell(0,wanted.size)
        for(part in dav.cards(wanted)){
            // Somebody may have changed a contact here while the answer was on its way. The newest one counts.
            ledger.turn(owner){now->
                val put=mutableListOf<Entry>();val gone=mutableListOf<String>()
                for((href,theirs) in part){val n=meet(href,now[href],theirs);if(n!=null)put.add(n) else if(href in now)gone.add(href);if(theirs==null)there.remove(href)}
                Ledger.Turn(Unit,put,gone)
            }
            done+=part.size;tell(done,wanted.size)
        }
        val home=books.firstOrNull{it.writable}?.href
        ledger.turn(owner){now->
            val put=mutableListOf<Entry>();val gone=mutableListOf<String>()
            for(e in now.values){
                if(e.book==Ledger.HERE){
                    // Kept here before there was an account. It goes into the first address book, and somebody who is there already is put together.
                    if(home==null)continue
                    val uid=Cards.values(e.raw,"UID").firstOrNull()
                    val twin=now.values.firstOrNull{it.book==home&&it.waits!=Waits.DELETE&&Cards.values(it.raw,"UID").firstOrNull()==uid}
                    val here=Entry(twin?.href?:(home+e.href.removePrefix(Ledger.HERE)),e.raw,waits=Waits.SAVE,at=e.at)
                    put.add(if(twin?.etag!=null)requireNotNull(meet(here.href,here,Clash(twin.raw,twin.etag))) else here);gone.add(e.href)
                }else if(e.href !in there&&(e.etag!=null||e.waits==Waits.SENT||e.tried!=null&&e.waits==Waits.DELETE)){val n=meet(e.href,e,null);if(n!=null)put.add(n) else gone.add(e.href)}
            }
            Ledger.Turn(Unit,put,gone,ledger.meta.copy(books=books).takeIf{it!=ledger.meta})
        }
        check(home!=null||ledger.entries().none{it.book==Ledger.HERE}){"There is no address book in GoreeCloud DAV that you can change. Add one there first."}
    }

    private fun push(ledger:Ledger,owner:String?,dav:Remote):Boolean {
        var again=false;val writable=ledger.meta.books.associate{it.href to it.writable}
        /** Changes one contact to what [work] makes of it, if it is still there. */
        fun one(href:String,work:(Entry)->Entry)=ledger.turn(owner){now->Ledger.Turn(Unit,listOfNotNull(now[href]?.let(work)))}
        for((href) in ledger.waiting().sortedBy{it.at}){
            val e=ledger.entry(href)?:continue
            if(e.clash!=null||e.refused!=null||e.waits!=Waits.SAVE&&e.waits!=Waits.DELETE)continue
            try{
                when(writable[bookOf(href)]){true->{};false->throw Refused("This address book is read only for you.");null->throw Refused("This address book is not there any more.")}
                if(e.waits==Waits.DELETE){
                    if(e.etag!=null)dav.remove(href,e.etag)
                    ledger.turn(owner){now->Ledger.Turn(Unit,gone=listOf(href).filter{now[it]?.waits==Waits.DELETE})}
                }else{
                    one(href){it.copy(tried=e.raw)}
                    dav.write(href,e.raw,e.etag)
                    one(href){if(it.waits==Waits.DELETE)it.copy(base=e.raw) else it.copy(base=e.raw,tried=e.raw,waits=if(it.raw==e.raw)Waits.SENT else Waits.SAVE)}
                }
                again=true
            }catch(_:RevisionConflict){again=true}catch(r:Refused){one(href){it.copy(refused=r.message)}}
        }
        return again
    }

    /** [tell] hears how many contacts have arrived, and of how many. */
    fun run(ledger:Ledger,dav:Remote,tell:(Int,Int)->Unit={_,_->}) {
        val owner=ledger.meta.account?.id
        repeat(ROUNDS){round->
            pull(ledger,owner,dav,if(round==0)tell else {_,_->})
            if(!push(ledger,owner,dav)){ledger.turn(owner){Ledger.Turn(Unit,meta=ledger.meta.copy(last=System.currentTimeMillis()))};return}
        }
        error("Contacts keep changing in DAV at the moment. The rest is sent later.")
    }
}
