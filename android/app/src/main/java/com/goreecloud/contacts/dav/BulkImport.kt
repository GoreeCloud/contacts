package com.goreecloud.contacts.dav

import java.nio.ByteBuffer
import java.nio.charset.CodingErrorAction
import java.io.InputStream
import java.io.ByteArrayOutputStream

data class BatchPlan(val ready:List<Card>,val skipped:List<Card>)
data class BatchResult(val added:Int,val skipped:Int,val uncertain:Int,val notAttempted:Int){
    fun summary()="Import: $added confirmed added, $skipped existing UID skipped, $uncertain unconfirmed, $notAttempted not attempted."+
        if(uncertain>0)" Refresh before retrying; the interrupted write may have succeeded." else ""
}
object BulkImport {
    const val LIMIT=4*1024*1024
    const val COUNT=50
    fun readBounded(input:InputStream):ByteArray {
        val out=ByteArrayOutputStream();val buffer=ByteArray(8192)
        while(true){val n=input.read(buffer);if(n<0)break;require(out.size()+n<=LIMIT){"Unsupported import size (4 MiB maximum)."};out.write(buffer,0,n)}
        return out.toByteArray()
    }
    fun parse(bytes:ByteArray):List<Card>{
        require(bytes.size in 1..LIMIT){"Unsupported import size (4 MiB maximum)."}
        val raw=try{Charsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString().removePrefix("\uFEFF")}catch(e:java.nio.charset.CharacterCodingException){throw IllegalArgumentException("Unsupported encoding: use UTF-8 vCard.")}
        val cards=mutableListOf<Card>();val uids=mutableSetOf<String>();var current:MutableList<String>?=null
        for(line in raw.split(Regex("\\r?\\n"))){
            if(line.equals("BEGIN:VCARD",true)){require(current==null){"Unsupported nested vCard."};current=mutableListOf(line);continue}
            val active=current
            if(active==null){require(line.isBlank()){"Unsupported content outside vCard."};continue}
            active.add(line)
            if(!line.equals("END:VCARD",true))continue
            require(cards.size<COUNT){"Unsupported import: maximum 50 contacts."}
            val card=CardImport.parse(active.joinToString("\r\n",postfix="\r\n").toByteArray(Charsets.UTF_8));current=null
            require(uids.add(card.uid)){"Unsupported file: repeated UID in import."}
            cards.add(card)
        }
        require(current==null&&cards.isNotEmpty()){"Unsupported incomplete or empty vCard file."}
        require(cards.sumOf{it.raw.toByteArray(Charsets.UTF_8).size}<=LIMIT){"Unsupported normalized import size."}
        return cards
    }
    fun plan(cards:List<Card>,existing:List<Card>):BatchPlan{
        val seen=existing.map{it.uid}.toSet()
        return BatchPlan(cards.filter{it.uid !in seen},cards.filter{it.uid in seen})
    }
    fun execute(cards:List<Card>,existing:List<Card>,write:(Card)->Unit):BatchResult{
        require(cards.size in 1..COUNT){"Unsupported import count."}
        val validated=parse(cards.joinToString(""){it.raw}.toByteArray(Charsets.UTF_8));val plan=plan(validated,existing);var added=0
        for(card in plan.ready){
            try{write(card);added++}
            catch(e:kotlinx.coroutines.CancellationException){throw e}
            catch(e:Exception){return BatchResult(added,plan.skipped.size,1,plan.ready.size-added-1)}
        }
        return BatchResult(added,plan.skipped.size,0,0)
    }
}
