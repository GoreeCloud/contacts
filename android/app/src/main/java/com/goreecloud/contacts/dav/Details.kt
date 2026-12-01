package com.goreecloud.contacts.dav

data class PostalAddress(val type:String="",val parts:List<String> = List(7){""},val source:String?=null)
data class Relationship(val type:String="contact",val name:String="",val source:String?=null)
data class ContactDetails(val addresses:List<PostalAddress> = emptyList(),val relationships:List<Relationship> = emptyList(),val unsupportedAddresses:Int=0,val unsupportedRelationships:Int=0)
data class DetailChanges(val remove:MutableMap<String,Int> = mutableMapOf(),val add:List<String> = emptyList()) {
    fun keep(line:String):Boolean {val n=remove[line]?:0;if(n==0)return true;remove[line]=n-1;return false}
}
object Details {
    val addressLabels=listOf("PO box","Extended address","Street","City / locality","State / region","Postal code","Country")
    val addressTypes=listOf("","home","work")
    val relationTypes=listOf("parent","child","sibling","spouse","kin","friend","co-worker","emergency","contact")
    private val simpleAddress=Regex("^ADR(?:;TYPE=(HOME|WORK))?$",RegexOption.IGNORE_CASE)
    private val simpleRelated=Regex("^(?:RELATED;TYPE=([a-z-]+);VALUE=text|RELATED;VALUE=text;TYPE=([a-z-]+)|X-GOREECLOUD-RELATED;TYPE=([a-z-]+))$",RegexOption.IGNORE_CASE)
    private fun split(value:String):List<String>? {
        val result=mutableListOf<String>();val part=StringBuilder();var i=0
        while(i<value.length){val c=value[i++];when(c){
            '\\'->{if(i==value.length)return null;when(val n=value[i++]){'n','N'->part.append('\n');',',';','\\'->part.append(n);else->return null}}
            ';'->{result.add(part.toString());part.clear()}
            ','->return null
            else->part.append(c)
        }}
        result.add(part.toString());return result
    }
    fun parse(raw:String):ContactDetails {
        val addresses=mutableListOf<PostalAddress>();val relationships=mutableListOf<Relationship>()
        var ua=0;var ur=0
        for(line in Cards.lines(raw)){
            val k=Cards.key(line);if(k !in setOf("ADR","RELATED","X-GOREECLOUD-RELATED"))continue
            if(':' !in line){if(k=="ADR")ua++ else ur++;continue}
            val prefix=line.substringBefore(':');val value=line.substringAfter(':',"")
            if(k=="ADR"){
                val m=simpleAddress.matchEntire(prefix);val parts=split(value)
                if(m!=null&&parts?.size==7)addresses.add(PostalAddress(m.groupValues[1].lowercase(java.util.Locale.ROOT),parts,line)) else ua++
            }else{
                val m=simpleRelated.matchEntire(prefix);val type=m?.groupValues?.drop(1)?.firstOrNull{it.isNotEmpty()}?.lowercase(java.util.Locale.ROOT).orEmpty()
                val parts=split(value)
                if(type in relationTypes&&parts?.size==1)relationships.add(Relationship(type,parts[0],line)) else ur++
            }
        }
        return ContactDetails(addresses,relationships,ua,ur)
    }
    private fun validate(s:String,max:Int):String {
        require(s.length<=max&&s.none{it in '\u0000'..'\u0008'||it=='\u000b'||it=='\u000c'||it in '\u000e'..'\u001f'||it=='\u007f'}){"Enter valid contact details within the field limits."}
        return s.trim()
    }
    fun changes(data:Card,raw:String,version:String):DetailChanges {
        val old=parse(raw);val remove=mutableMapOf<String,Int>();val add=mutableListOf<String>()
        fun removeLine(line:String){remove[line]=(remove[line]?:0)+1}
        require(data.addresses.size<=maxOf(40,old.addresses.size)&&data.relationships.size<=maxOf(40,old.relationships.size)){"Enter no more than 40 addresses or relationships."}
        val availableA=old.addresses.toMutableList()
        for(a in data.addresses){
            if(a.source!=null){val i=availableA.indexOfFirst{it.source==a.source};require(i>=0){"Unsupported address source."};val prior=availableA.removeAt(i);if(prior==a)continue;removeLine(a.source)}
            require(a.type in addressTypes&&a.parts.size==7){"Unsupported address format."}
            val parts=a.parts.map{validate(it,500)}
            require(parts.any{it.isNotEmpty()}){"Enter at least one address field, or remove the empty address."}
            add.add("ADR"+(if(a.type.isNotEmpty())";TYPE="+a.type.uppercase(java.util.Locale.ROOT) else "")+":"+parts.joinToString(";"){Cards.escape(it)})
        }
        availableA.forEach{removeLine(requireNotNull(it.source))}
        val availableR=old.relationships.toMutableList()
        for(r in data.relationships){
            if(r.source!=null){val i=availableR.indexOfFirst{it.source==r.source};require(i>=0){"Unsupported relationship source."};val prior=availableR.removeAt(i);if(prior==r)continue;removeLine(r.source)}
            require(r.type in relationTypes){"Unsupported relationship type."}
            val name=validate(r.name,300);require(name.isNotEmpty()){"Enter a relationship name."}
            add.add((if(version=="4.0")"RELATED;TYPE="+r.type+";VALUE=text" else "X-GOREECLOUD-RELATED;TYPE="+r.type)+":"+Cards.escape(name))
        }
        availableR.forEach{removeLine(requireNotNull(it.source))}
        return DetailChanges(remove,add)
    }
}
