package com.goreecloud.contacts.dav

import java.nio.ByteBuffer
import java.nio.charset.CodingErrorAction
import java.security.MessageDigest
import java.io.InputStream
import java.io.ByteArrayOutputStream

object CardImport {
    const val LIMIT=512*1024
    fun readBounded(input:InputStream):ByteArray {
        val out=ByteArrayOutputStream()
        val buffer=ByteArray(8192)
        while(true){
            val n=input.read(buffer);if(n<0)break
            require(out.size()+n<=LIMIT){"Unsupported vCard size (512 KiB maximum)."}
            out.write(buffer,0,n)
        }
        return out.toByteArray()
    }
    fun parse(bytes:ByteArray):Card {
        require(bytes.size in 1..LIMIT){"Unsupported vCard size (512 KiB maximum)."}
        val raw=try{Charsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString().removePrefix("\uFEFF")}catch(e:java.nio.charset.CharacterCodingException){throw IllegalArgumentException("Unsupported encoding: use UTF-8 vCard.")}
        require(!raw.any{it in '\u0000'..'\u0008'||it=='\u000B'||it=='\u000C'||it in '\u000E'..'\u001F'||it=='\u007F'||it in '\u202A'..'\u202E'||it in '\u2066'..'\u2069'}&&!Regex("\\r(?!\\n)").containsMatchIn(raw)){"Unsupported vCard control characters."}
        val lines=Cards.lines(raw)
        require(lines.firstOrNull()?.equals("BEGIN:VCARD",true)==true&&lines.lastOrNull()?.equals("END:VCARD",true)==true&&lines.count{Cards.key(it) in setOf("BEGIN","END")}==2&&lines.all{':' in it}){"Unsupported file: select exactly one vCard."}
        val versions=Cards.values(raw,"VERSION");val uids=Cards.values(raw,"UID");val names=Cards.values(raw,"FN")
        require(versions.size==1&&versions[0] in setOf("3.0","4.0")&&uids.size==1&&uids[0].isNotBlank()&&uids[0].length<=200&&names.size==1&&names[0].isNotBlank()&&names[0].length<=300){"Unsupported vCard: one VERSION, UID and FN required."}
        require(versions[0]!="4.0"||lines.none{Cards.key(it)=="PHOTO"}){"Unsupported vCard 4.0 photo import on this server; original file retained."}
        require(lines.all{PhotoProperty.importEncodingAllowed(it)}){"Unsupported encoded properties; use a plain UTF-8 vCard."}
        val kinds=Cards.values(raw,"KIND")+Cards.values(raw,"X-ADDRESSBOOKSERVER-KIND")
        require(kinds.all{it.equals("individual",true)}&&lines.none{Cards.key(it) in setOf("MEMBER","X-ADDRESSBOOKSERVER-MEMBER")}){"Unsupported group or non-individual card."}
        val normalized=raw.replace(Regex("\\r?\\n"),"\r\n").trimEnd('\r','\n')+"\r\n"
        require(normalized.toByteArray(Charsets.UTF_8).size<=LIMIT){"Unsupported normalized vCard size."}
        return Cards.parse(normalized)
    }
    fun path(book:String,uid:String):String {
        val hash=MessageDigest.getInstance("SHA-256").digest(uid.toByteArray(Charsets.UTF_8)).joinToString(""){"%02x".format(it.toInt() and 255)}
        return book+"import-"+hash+".vcf"
    }
    fun assertNew(card:Card,existing:List<Card>){require(existing.none{it.uid==card.uid}){"This vCard UID already exists in the selected address book. Nothing was overwritten."}}
}
