package com.goreecloud.contacts.dav

import java.io.InputStream
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.charset.CodingErrorAction

data class RecoveryData(val contacts:List<Card>,val groups:Int,val unsupported:Int,val groupCards:List<Card> = emptyList())
data class RecoveryReview(val target:String,val data:RecoveryData,val plan:BatchPlan,val groupPlans:List<GroupRecoveryPlan> = emptyList()){
    val canRestore get()=BackupRecovery.withinLimits(plan.ready)
}
object BackupRecovery {
    const val MAX_FILE=OfflineEnvelope.MAX_BYTES+48
    const val MAX_RECORDS=500
    fun readBounded(input:InputStream):ByteArray{
        val out=ByteArrayOutputStream();val buf=ByteArray(8192)
        try{while(true){val n=input.read(buf);if(n<0)break;require(out.size()+n<=MAX_FILE){"Unsupported backup size."};out.write(buf,0,n)};return out.toByteArray()}
        finally{buf.fill(0)}
    }
    fun unlock(envelope:ByteArray,pass:CharArray):RecoveryData{
        val plain=try{OfflineEnvelope.open(envelope,pass)}catch(e:Exception){throw IllegalArgumentException("Unsupported backup, wrong passphrase or damaged file.")}
        return try{parse(plain)}finally{plain.fill(0)}
    }
    fun parse(bytes:ByteArray):RecoveryData{
        require(bytes.size in 1..OfflineEnvelope.MAX_BYTES){"Unsupported backup size."}
        val raw=try{Charsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString()}catch(e:java.nio.charset.CharacterCodingException){throw IllegalArgumentException("Unsupported backup encoding.")}
        require(!raw.contains(0.toChar())&&!Regex("\\r(?!\\n)").containsMatchIn(raw)){"Unsupported backup control characters."}
        val cards=mutableListOf<Card>();val groupCards=mutableListOf<Card>();val uids=mutableSetOf<String>()
        var groups=0;var unsupported=0;var count=0;var current:StringBuilder?=null;var recordLines=0
        for(line in raw.lineSequence()){
            if(line.equals("BEGIN:VCARD",true)){require(current==null){"Unsupported nested backup record."};current=StringBuilder("BEGIN:VCARD\r\n");recordLines=1;continue}
            val active=current
            if(active==null){require(line.isBlank()){"Unsupported backup content outside vCard."};continue}
            require(++recordLines<=32768){"Unsupported backup record line count."}
            active.append(line).append("\r\n")
            if(!line.equals("END:VCARD",true))continue
            require(++count<=MAX_RECORDS){"Unsupported backup: maximum 500 records."}
            val record=active.toString();current=null
            val lines=Cards.lines(record)
            require(lines.count{Cards.key(it) in setOf("BEGIN","END")}==2){"Unsupported backup record boundaries."}
            val uid=Cards.values(record,"UID")
            require(uid.size==1&&uid[0].isNotBlank()&&uids.add(uid[0])){"Unsupported backup: missing or repeated UID."}
            val kinds=Cards.values(record,"KIND")+Cards.values(record,"X-ADDRESSBOOKSERVER-KIND")
            if(kinds.any{it.equals("group",true)}||lines.any{Cards.key(it) in setOf("MEMBER","X-ADDRESSBOOKSERVER-MEMBER")}){groups++;try{groupCards.add(GroupRecovery.parse(record))}catch(_:IllegalArgumentException){};continue}
            val data=record.toByteArray(Charsets.UTF_8)
            try{cards.add(CardImport.parse(data))}catch(e:IllegalArgumentException){unsupported++}finally{data.fill(0)}
        }
        require(current==null&&count>0){"Unsupported incomplete or empty backup."}
        return RecoveryData(cards,groups,unsupported,groupCards)
    }
    fun withinLimits(cards:List<Card>)=cards.size in 1..BulkImport.COUNT&&cards.sumOf{it.raw.toByteArray(Charsets.UTF_8).size}<=BulkImport.LIMIT
}
