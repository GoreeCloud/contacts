package com.goreecloud.contacts.dav

import java.util.UUID
data class Card(val uid:String="", val name:String="", val email:List<String> = emptyList(), val phone:List<String> = emptyList(), val org:String="", val note:String="", val group:Boolean=false, val members:List<String> = emptyList(), val raw:String="", val href:String="", val etag:String="")
object Cards {
    fun lines(raw:String)=raw.replace(Regex("\\r?\\n[ \\t]"),"").split(Regex("\\r?\\n")).filter { it.isNotEmpty() }
    fun key(s:String)=s.substringBefore(':').substringBefore(';').substringAfterLast('.').uppercase()
    fun escape(s:String)=s.replace("\\","\\\\").replace(Regex("\\r\\n|\\r|\\n")){"\\n"}.replace(";","\\;").replace(",","\\,")
    fun unescape(s:String)=Regex("\\\\([nN,;\\\\])").replace(s){ if(it.groupValues[1].equals("n",true)) "\n" else it.groupValues[1] }
    fun values(raw:String,k:String)=lines(raw).filter { key(it)==k }.map{unescape(it.substringAfter(':'))}
    fun parse(raw:String,href:String="",etag:String=""):Card {
        fun v(k:String)=values(raw,k)
        return Card(v("UID").firstOrNull().orEmpty(),v("FN").firstOrNull()?: "(Unnamed)",v("EMAIL"),v("TEL"),v("ORG").firstOrNull().orEmpty(),v("NOTE").firstOrNull().orEmpty(),v("KIND").contains("group")||v("X-ADDRESSBOOKSERVER-KIND").contains("group"),(v("MEMBER")+v("X-ADDRESSBOOKSERVER-MEMBER")).map{it.replaceFirst(Regex("^urn:uuid:",RegexOption.IGNORE_CASE),"")},raw,href,etag)
    }
    private fun fold(s:String):String {
        val result=StringBuilder(); var n=0
        s.codePoints().forEach { cp -> val ch=String(Character.toChars(cp)); val b=ch.toByteArray(Charsets.UTF_8).size; if(n+b>75){result.append("\r\n ");n=1};result.append(ch);n+=b }
        return result.toString()
    }
    fun encode(data:Card,old:Card?):String {
        require(data.name.isNotBlank()&&data.name.length<=300){"Enter a name (up to 300 characters)."}
        require(old==null||old.uid.isNotBlank()){"Cannot safely edit card without UID."}
        val changed=mutableSetOf("FN")
        if(data.group) changed.addAll(listOf("MEMBER","X-ADDRESSBOOKSERVER-MEMBER"))
        else {
            if(old==null||old.email!=data.email)changed.add("EMAIL")
            if(old==null||old.phone!=data.phone)changed.add("TEL")
            if(old==null||old.org!=data.org)changed.add("ORG")
            if(old==null||old.note!=data.note)changed.add("NOTE")
        }
        val l=if(old!=null)lines(old.raw).filter{key(it)!="END"&&key(it)!in changed}.toMutableList() else mutableListOf("BEGIN:VCARD","VERSION:3.0","UID:"+UUID.randomUUID(),"N:"+escape(data.name.trim())+";;;;")
        require(l.any{key(it)=="BEGIN"}&&l.any{key(it)=="VERSION"}){"Unsupported vCard."}
        l.add("FN:"+escape(data.name.trim()))
        if(data.group){
            if(old==null)l.add("X-ADDRESSBOOKSERVER-KIND:group")
            val k=if(old!=null&&values(old.raw,"KIND").contains("group"))"MEMBER" else "X-ADDRESSBOOKSERVER-MEMBER"
            data.members.distinct().forEach{ require(it.matches(Regex("[A-Za-z0-9._@+-]{1,200}"))){"Unsupported member UID."};l.add(k+":urn:uuid:"+it) }
        } else {
            mapOf("EMAIL" to data.email,"TEL" to data.phone,"ORG" to listOf(data.org),"NOTE" to listOf(data.note)).forEach{(k,vs)->if(k in changed)vs.filter{it.isNotBlank()}.forEach{l.add(k+":"+escape(it.trim()))}}
        }
        return (l+"END:VCARD").joinToString("\r\n",postfix="\r\n"){fold(it)}
    }
}
