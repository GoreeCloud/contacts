package com.goreecloud.contacts.dav

import java.util.UUID
data class Card(val uid:String="", val name:String="", val email:List<String> = emptyList(), val phone:List<String> = emptyList(), val org:String="", val note:String="", val group:Boolean=false, val members:List<String> = emptyList(), val raw:String="", val href:String="", val etag:String="",val nickname:String="",val title:String="",val websites:List<String> = emptyList(),val birthday:String="",val anniversary:String="",val favorite:Boolean=false,val archived:Boolean=false,val addresses:List<PostalAddress> = emptyList(),val relationships:List<Relationship> = emptyList(),val unsupportedAddresses:Int=0,val unsupportedRelationships:Int=0,val photoEdit:String?=null,val phoneEdits:List<LabeledValue>?=null,val emailEdits:List<LabeledValue>?=null,val nameEdit:NameParts?=null,val trashed:Boolean=false)
object Cards {
    fun lines(raw:String)=raw.replace(Regex("\\r?\\n[ \\t]"),"").split(Regex("\\r?\\n")).filter { it.isNotEmpty() }
    fun key(s:String)=s.substringBefore(':').substringBefore(';').substringAfterLast('.').uppercase()
    fun escape(s:String)=s.replace("\\","\\\\").replace(Regex("\\r\\n|\\r|\\n")){"\\n"}.replace(";","\\;").replace(",","\\,")
    fun unescape(s:String)=Regex("\\\\([nN,;\\\\])").replace(s){ if(it.groupValues[1].equals("n",true)) "\n" else it.groupValues[1] }
    fun values(raw:String,k:String)=lines(raw).filter { key(it)==k }.map{unescape(it.substringAfter(':'))}
    private fun displayDate(s:String)=if(s.matches(Regex("[0-9]{8}")))s.substring(0,4)+"-"+s.substring(4,6)+"-"+s.substring(6) else s
    private fun dateValue(s:String,version:String):String {
        require(s.matches(Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}"))&&!s.startsWith("0000")){"Enter a valid date (YYYY-MM-DD)."}
        try{java.time.LocalDate.parse(s)}catch(e:java.time.DateTimeException){throw IllegalArgumentException("Enter a valid date (YYYY-MM-DD).")}
        return if(version=="4.0")s.replace("-","") else s
    }
    private val annKeys=setOf("ANNIVERSARY","X-GOREECLOUD-ANNIVERSARY")
    private fun profileChanges(data:Card,old:Card?,version:String):Pair<Set<String>,List<String>> {
        val previous=old?.let{parse(it.raw)}?:Card()
        val changed=mutableSetOf<String>();val added=mutableListOf<String>()
        fun update(keys:Set<String>,before:String,after:String,make:(String,List<String>)->String){
            if(before==after)return
            val existing=old?.let{lines(it.raw).filter{l->key(l) in keys}}?:emptyList()
            require(existing.size<=1){"Unsupported repeated profile property; original retained."}
            changed.addAll(keys)
            val v=after.trim();if(v.isEmpty())return
            require(v.length<=300){"Enter a profile field of at most 300 characters."}
            added.add(make(v,existing))
        }
        update(setOf("NICKNAME"),previous.nickname,data.nickname){v,_->"NICKNAME:"+escape(v)}
        update(setOf("TITLE"),previous.title,data.title){v,_->"TITLE:"+escape(v)}
        update(setOf("BDAY"),previous.birthday,data.birthday){v,_->"BDAY:"+dateValue(v,version)}
        update(annKeys,previous.anniversary,data.anniversary){v,e->(e.firstOrNull()?.let{key(it)}?:if(version=="4.0")"ANNIVERSARY" else "X-GOREECLOUD-ANNIVERSARY")+":"+dateValue(v,version)}
        if(previous.websites!=data.websites){
            changed.add("URL")
            for(input in data.websites){val v=input.trim();if(v.isEmpty())continue
                require(v.length<=2048&&v.matches(Regex("https?://[^\\s\\p{Cntrl}]+",RegexOption.IGNORE_CASE))){"Enter an HTTP or HTTPS website without spaces."}
                val uri=try{java.net.URI(v)}catch(e:Exception){throw IllegalArgumentException("Enter a valid website.")}
                require(!uri.host.isNullOrBlank()&&uri.userInfo==null){"Enter a website without credentials."}
                added.add("URL:"+v)
            }
        }
        for((k,flags) in mapOf("X-GOREECLOUD-FAVORITE" to (previous.favorite to data.favorite),"X-GOREECLOUD-ARCHIVED" to (previous.archived to data.archived),"X-GOREECLOUD-TRASHED" to (previous.trashed to data.trashed))){
            if(flags.first!=flags.second){changed.add(k);if(flags.second)added.add(k+":TRUE")}
        }
        return changed to added
    }
    fun parse(raw:String,href:String="",etag:String=""):Card {
        fun v(k:String)=values(raw,k)
        val details=Details.parse(raw)
        return Card(v("UID").firstOrNull().orEmpty(),v("FN").firstOrNull()?: "(Unnamed)",v("EMAIL"),v("TEL"),v("ORG").firstOrNull().orEmpty(),v("NOTE").firstOrNull().orEmpty(),v("KIND").contains("group")||v("X-ADDRESSBOOKSERVER-KIND").contains("group"),(v("MEMBER")+v("X-ADDRESSBOOKSERVER-MEMBER")).map{it.replaceFirst(Regex("^urn:uuid:",RegexOption.IGNORE_CASE),"")},raw,href,etag,nickname=v("NICKNAME").firstOrNull().orEmpty(),title=v("TITLE").firstOrNull().orEmpty(),websites=v("URL"),birthday=displayDate(v("BDAY").firstOrNull().orEmpty()),anniversary=displayDate((v("ANNIVERSARY")+v("X-GOREECLOUD-ANNIVERSARY")).firstOrNull().orEmpty()),favorite=v("X-GOREECLOUD-FAVORITE").contains("TRUE"),archived=v("X-GOREECLOUD-ARCHIVED").contains("TRUE"),addresses=details.addresses,relationships=details.relationships,unsupportedAddresses=details.unsupportedAddresses,unsupportedRelationships=details.unsupportedRelationships,trashed=v("X-GOREECLOUD-TRASHED").contains("TRUE"))
    }
    private fun fold(s:String):String {
        val result=StringBuilder(); var n=0
        s.codePoints().forEach { cp -> val ch=String(Character.toChars(cp)); val b=ch.toByteArray(Charsets.UTF_8).size; if(n+b>75){result.append("\r\n ");n=1};result.append(ch);n+=b }
        return result.toString()
    }
    internal fun join(lines:List<String>)=lines.joinToString("\r\n",postfix="\r\n"){fold(it)}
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
        if(old!=null&&data.name.trim()==old.name)changed.remove("FN")
        if(old!=null&&data.group&&data.members==old.members){changed.remove("MEMBER");changed.remove("X-ADDRESSBOOKSERVER-MEMBER")}
        val extras=if(data.group)emptySet<String>() to emptyList<String>() else profileChanges(data,old,old?.let{values(it.raw,"VERSION").firstOrNull()}?:"3.0")
        changed.addAll(extras.first)
        val photoLine=if(!data.group&&data.photoEdit!=null){
            changed.add("PHOTO")
            PhotoProperty.line(data.photoEdit,old?.let{values(it.raw,"VERSION").firstOrNull()}?:"3.0")
        }else null
        val typed=mutableListOf<String>()
        if(!data.group)for((k,edits) in listOf("TEL" to data.phoneEdits,"EMAIL" to data.emailEdits)){
            if(edits!=null){changed.add(k);typed.addAll(LabeledValues.encode(old?.raw.orEmpty(),k,edits,old?.let{values(it.raw,"VERSION").firstOrNull()}?:"3.0"))}
        }
        val details=if(data.group)DetailChanges() else Details.changes(data,old?.raw.orEmpty(),old?.let{values(it.raw,"VERSION").firstOrNull()}?:"3.0")
        val structured=if(!data.group&&data.nameEdit!=null){changed.add("N");StructuredName.encode(old?.raw.orEmpty(),data.nameEdit)}else null
        val l=if(old!=null)lines(old.raw).filter{key(it)!="END"&&key(it)!in changed&&details.keep(it)}.toMutableList() else mutableListOf("BEGIN:VCARD","VERSION:3.0","UID:"+UUID.randomUUID(),"N:"+escape(data.name.trim())+";;;;").also{if(structured!=null)it.removeAt(it.lastIndex)}
        require(l.any{key(it)=="BEGIN"}&&l.any{key(it)=="VERSION"}){"Unsupported vCard."}
        if(structured!=null)l.add(structured)
        if("FN" in changed)l.add("FN:"+escape(data.name.trim()))
        if(data.group){
            if(old==null)l.add("X-ADDRESSBOOKSERVER-KIND:group")
            val k=if(old!=null&&values(old.raw,"KIND").contains("group"))"MEMBER" else "X-ADDRESSBOOKSERVER-MEMBER"
            if("MEMBER" in changed)data.members.distinct().forEach{ require(it.matches(Regex("[A-Za-z0-9._@+-]{1,200}"))){"Unsupported member UID."};l.add(k+":urn:uuid:"+it) }
        } else {
            mapOf("EMAIL" to data.email,"TEL" to data.phone,"ORG" to listOf(data.org),"NOTE" to listOf(data.note)).forEach{(k,vs)->if(k in changed&&!(k=="TEL"&&data.phoneEdits!=null)&&!(k=="EMAIL"&&data.emailEdits!=null))vs.filter{it.isNotBlank()}.forEach{l.add(k+":"+escape(it.trim()))}}
        }
        return join(l+extras.second+details.add+typed+listOfNotNull(photoLine)+"END:VCARD")
    }
}
