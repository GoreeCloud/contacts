package com.goreecloud.contacts.dav

/** Simple standard TYPE labels; unsupported imported parameters remain read-only and intact. */
data class LabeledValue(val value:String="",val type:String="",val source:Int?=null,val editable:Boolean=true,val preferred:Boolean=false)
object LabeledValues {
    fun options(key:String)=if(key=="TEL")listOf("","CELL","HOME","WORK","FAX","PAGER") else listOf("","HOME","WORK")
    private fun version(raw:String)=Cards.values(raw,"VERSION").firstOrNull()?:"3.0"
    fun parse(raw:String,key:String):List<LabeledValue>{
        val v=version(raw)
        return Cards.lines(raw).filter{Cards.key(it)==key}.mapIndexed{i,line->
            val head=line.substringBefore(':').uppercase(java.util.Locale.ROOT)
            val text=Cards.unescape(line.substringAfter(':'))
            val chunks=head.split(';')
            val params=chunks.drop(1)
            val types=params.filter{it.startsWith("TYPE=")}
            val tokens=types.singleOrNull()?.substringAfter('=')?.split(',')?:emptyList()
            val type=tokens.filter{it!="PREF"}.singleOrNull().orEmpty()
            val pref=if(v=="4.0")"PREF=1" in params else "PREF" in tokens
            val allowed=chunks[0]==key&&types.size<=1&&tokens.distinct().size==tokens.size&&tokens.all{it=="PREF"&&v=="3.0"||it.isNotEmpty()&&it in options(key)}&&tokens.count{it!="PREF"}<=1&&params.distinct().size==params.size&&params.all{it.startsWith("TYPE=")||v=="4.0"&&it=="PREF=1"||v=="4.0"&&key=="TEL"&&it=="VALUE=TEXT"}&&(v!="4.0"||key!="TEL"||"VALUE=TEXT" in params)
            LabeledValue(text,type,i,allowed&&!text.any{it.isISOControl()},pref)

        }
    }
    fun rows(card:Card,key:String)= (if(key=="TEL")card.phoneEdits else card.emailEdits) ?: parse(card.raw,key)
    fun label(type:String)=when(type){"CELL"->"Mobile";"HOME"->"Home";"WORK"->"Work";"FAX"->"Fax";"PAGER"->"Pager";else->"Other"}
    fun encode(raw:String,key:String,edits:List<LabeledValue>,version:String):List<String>{
        val original=Cards.lines(raw).filter{Cards.key(it)==key}
        val parsed=parse(raw,key)
        val sources=edits.mapNotNull{it.source}
        require(sources.distinct().size==sources.size&&sources.all{it in original.indices}){"Invalid contact field reference."}
        require(edits.count{it.source==null}<=40){"Too many new contact fields."}
        require(parsed.filter{!it.editable}.all{p->edits.any{it==p}}){"Advanced contact fields must be retained."}
        return edits.mapNotNull{row->
            val prior=row.source?.let{parsed[it]}
            if(prior==row)original[row.source!!]
            else {
                require(row.editable&&prior?.editable!=false){"Advanced contact fields must be retained."}
                require(row.type in options(key)){"Unsupported contact field label."}
                val value=row.value.trim()
                if(value.isEmpty())null else {
                    require(value.length<=500&&!value.any{it.isISOControl()}){"Invalid contact field value."}
                    require(version in listOf("3.0","4.0")){"Unsupported vCard version."}
                    val types=listOfNotNull(row.type.takeIf{it.isNotEmpty()},"PREF".takeIf{row.preferred&&version=="3.0"})
                    key+(if(version=="4.0"&&key=="TEL")";VALUE=text" else "")+(if(types.isNotEmpty())";TYPE="+types.joinToString(",") else "")+(if(row.preferred&&version=="4.0")";PREF=1" else "")+":"+Cards.escape(value)
                }
            }
        }
    }
}
