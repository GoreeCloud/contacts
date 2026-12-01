package com.goreecloud.contacts.dav

data class NameParts(val family:String="",val given:String="",val middle:String="",val prefix:String="",val suffix:String="")
object StructuredName {
    // N is a five-component structured text value, not a split on every semicolon.
    fun parse(raw:String):NameParts? {
        val fields=Cards.lines(raw).filter{Cards.key(it)=="N"}
        if(fields.isEmpty())return NameParts()
        val line=fields.singleOrNull()?:return null
        if(!line.startsWith("N:",ignoreCase=true))return null
        val parts=mutableListOf<String>();val current=StringBuilder();var escaped=false
        for(ch in line.substringAfter(':')){
            if(escaped){if(ch !in listOf('\\',';',',','n','N'))return null;current.append('\\').append(ch);escaped=false}
            else when(ch){'\\'->escaped=true;';'->{parts.add(Cards.unescape(current.toString()));current.clear()};','->return null;else->current.append(ch)}
        }
        if(escaped)return null
        parts.add(Cards.unescape(current.toString()))
        if(parts.size!=5||parts.any{it.any{ch->ch.isISOControl()}})return null
        return NameParts(parts[0],parts[1],parts[2],parts[3],parts[4])
    }
    fun display(p:NameParts)=listOf(p.prefix,p.given,p.middle,p.family,p.suffix).map{it.trim()}.filter{it.isNotEmpty()}.joinToString(" ")
    fun encode(raw:String,p:NameParts):String {
        require(parse(raw)!=null){"Advanced imported structured name must be retained."}
        val parts=listOf(p.family,p.given,p.middle,p.prefix,p.suffix)
        require(parts.all{it.length<=300&&!it.any{ch->ch.isISOControl()}}){"Invalid structured name component."}
        return "N:"+parts.joinToString(";"){Cards.escape(it.trim())}
    }
}
