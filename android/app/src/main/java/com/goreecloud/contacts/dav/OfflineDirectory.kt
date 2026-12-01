package com.goreecloud.contacts.dav

import java.io.*
import java.nio.ByteBuffer
import java.nio.charset.CodingErrorAction
import java.nio.file.Files
import java.nio.file.StandardCopyOption

data class OfflineContact(val name:String,val organization:String,val phones:List<String>,val emails:List<String>)
data class OfflineSnapshot(val account:String,val book:String,val bookName:String,val capturedAt:Long,val contacts:List<OfflineContact>)

/** Minimal, read-only directory snapshot; deliberately not a full backup or a DAV session. */
object OfflineDirectory {
    const val MAX_RECORDS=5000
    const val MAX_BYTES=4*1024*1024
    private const val MAX_FIELD=4096
    private const val MAX_VALUES=40
    private val userPattern=Regex("[A-Za-z0-9_.-]{1,80}")
    private fun validOwner(account:String,book:String)=userPattern.matches(account)&&account!="."&&account!=".."&&book.matches(Regex("/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/"))&&book.startsWith("/"+account+"/")&&book.split('/').none{it=="."||it==".."}
    fun capture(account:String,book:String,name:String,now:Long,cards:List<Card>):OfflineSnapshot {
        require(validOwner(account,book)&&now>0){"Unsupported offline address book."}
        val active=cards.filter{!it.group&&!it.archived&&!it.trashed}
        require(active.size<=MAX_RECORDS&&active.map{it.href}.distinct().size==active.size&&active.all{it.href.startsWith(book)&&it.href.removePrefix(book).matches(Regex("[A-Za-z0-9_.-]+\\.vcf"))}){"Unsupported offline directory size or identity."}
        return OfflineSnapshot(account,book,name,now,active.map{OfflineContact(it.name,it.org,it.phone,it.email)})
    }
    fun encode(snapshot:OfflineSnapshot):ByteArray {
        require(validOwner(snapshot.account,snapshot.book)&&snapshot.capturedAt>0&&snapshot.contacts.size<=MAX_RECORDS){"Unsupported offline snapshot."}
        val buffer=ByteArrayOutputStream()
        DataOutputStream(buffer).use{out->
            fun field(s:String){
                val b=s.toByteArray(Charsets.UTF_8)
                try{require(b.size<=MAX_FIELD&&buffer.size()+4+b.size<=MAX_BYTES&&!s.contains(0.toChar())){"Unsupported offline field or size."};out.writeInt(b.size);out.write(b)}finally{b.fill(0)}
            }
            fun fields(items:List<String>){require(items.size<=MAX_VALUES){"Unsupported offline field count."};out.writeInt(items.size);items.forEach{field(it)}}
            out.writeInt(0x47434F31);field(snapshot.account);field(snapshot.book);field(snapshot.bookName);out.writeLong(snapshot.capturedAt);out.writeInt(snapshot.contacts.size)
            for(c in snapshot.contacts){field(c.name);field(c.organization);fields(c.phones);fields(c.emails)}
        }
        require(buffer.size()<=MAX_BYTES){"Unsupported offline snapshot size."}
        return buffer.toByteArray()
    }
    fun decode(bytes:ByteArray,account:String):OfflineSnapshot {
        require(bytes.size in 1..MAX_BYTES){"Unsupported offline snapshot size."}
        try{DataInputStream(ByteArrayInputStream(bytes)).use{input->
            fun field():String{
                val n=input.readInt();require(n in 0..MAX_FIELD&&n<=input.available()){"Unsupported offline field."}
                val b=ByteArray(n);input.readFully(b)
                return try{Charsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(b)).toString().also{require(!it.contains(0.toChar()))}}finally{b.fill(0)}
            }
            fun fields():List<String>{val n=input.readInt();require(n in 0..MAX_VALUES);return List(n){field()}}
            require(input.readInt()==0x47434F31){"Unsupported offline snapshot format."}
            val owner=field();val book=field();val name=field();val at=input.readLong();val n=input.readInt()
            require(owner==account&&validOwner(owner,book)&&at>0&&n in 0..MAX_RECORDS){"Unsupported offline account or snapshot."}
            val contacts=List(n){OfflineContact(field(),field(),fields(),fields())}
            require(input.available()==0){"Unsupported trailing offline data."}
            return OfflineSnapshot(owner,book,name,at,contacts)
        }}catch(e:Exception){throw IllegalArgumentException("Unsupported offline account or snapshot.")}
    }
    fun seal(snapshot:OfflineSnapshot,password:CharArray):ByteArray {
        val bytes=encode(snapshot)
        return try{OfflineEnvelope.seal(bytes,password)}finally{bytes.fill(0)}
    }
    fun open(envelope:ByteArray,account:String,password:CharArray):OfflineSnapshot {
        require(envelope.size in 49..(MAX_BYTES+48)){"Unsupported offline cache size."}
        val bytes=try{OfflineEnvelope.open(envelope,password)}catch(_:Exception){throw IllegalArgumentException("Unsupported offline account, passphrase or damaged cache.")}
        return try{decode(bytes,account)}finally{bytes.fill(0)}
    }
    fun search(snapshot:OfflineSnapshot,query:String):List<OfflineContact>{
        val q=Directory.normalized(query);val digits=Directory.phoneKey(query)
        return snapshot.contacts.filter{c->q.isEmpty()||(listOf(c.name,c.organization)+c.phones+c.emails).any{Directory.normalized(it).contains(q)}||digits.isNotEmpty()&&c.phones.any{Directory.phoneKey(it).contains(digits)}}.sortedBy{Directory.normalized(it.name)}
    }
}

/** Single app-private cache. No replacement; explicit deletion precedes a new capture. */
class OfflineStore(private val directory:File){
    private val target=File(directory,"contacts-offline.gcc")
    private val pending=File(directory,"contacts-offline.pending")
    fun exists()=target.exists()||pending.exists()
    fun available()=target.isFile
    fun save(snapshot:OfflineSnapshot,password:CharArray)=synchronized(lock){
        require(!exists()){"Unsupported replacement. Remove the existing offline cache first."}
        val encrypted=OfflineDirectory.seal(snapshot,password)
        try{
            require(directory.isDirectory){"Unsupported offline storage."}
            require(pending.createNewFile()){"Unsupported offline staging file."}
            try{
                FileOutputStream(pending).use{it.write(encrypted);it.fd.sync()}
                require(!target.exists()){"Unsupported offline replacement."}
                Files.move(pending.toPath(),target.toPath(),StandardCopyOption.ATOMIC_MOVE)
            }finally{if(pending.exists())pending.delete()}
        }finally{encrypted.fill(0)}
        Unit
    }
    fun unlock(account:String,password:CharArray):OfflineSnapshot=synchronized(lock){
        require(target.isFile&&target.length() in 49..(OfflineDirectory.MAX_BYTES+48).toLong()){"Unsupported or absent offline cache."}
        val bytes=FileInputStream(target).use{input->
            val out=ByteArrayOutputStream();val buf=ByteArray(8192)
            try{while(true){val n=input.read(buf);if(n<0)break;require(out.size()+n<=OfflineDirectory.MAX_BYTES+48){"Unsupported offline cache size."};out.write(buf,0,n)};out.toByteArray()}finally{buf.fill(0)}
        }
        try{OfflineDirectory.open(bytes,account,password)}finally{bytes.fill(0)}
    }
    fun remove()=synchronized(lock){
        for(file in listOf(target,pending))require(!file.exists()||file.delete()){"Unsupported offline cache removal."}
        require(!exists()){"Unsupported offline cache removal."}
    }
    companion object{private val lock=Any()}
}
