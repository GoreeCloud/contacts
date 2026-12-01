package com.goreecloud.contacts.dav

/** Non-destructive, explicitly previewed transfer of simple contact methods. */
object ContactTransfer {
    data class Plan(val data:Card,val phones:List<LabeledValue>,val emails:List<LabeledValue>,val skipped:Int)
    fun eligible(c:Card)=!c.group&&!c.trashed&&!c.archived&&c.uid.isNotBlank()&&c.href.isNotBlank()
    fun plan(source:Card,target:Card?=null):Plan{
        require(eligible(source)&& (target==null||eligible(target)&&source.href!=target.href&&source.uid!=target.uid)){"Unsupported contact transfer."}
        var skipped=0
        fun additions(k:String):List<LabeledValue>{
            val existing=target?.let{LabeledValues.rows(it,k)}.orEmpty()
            fun identity(s:String):String=if(k=="TEL")Directory.phoneKey(s).ifBlank{s.trim()} else s.trim().lowercase(java.util.Locale.ROOT)
            val seen=existing.map{identity(it.value)}.toMutableSet()
            return LabeledValues.rows(source,k).mapNotNull{r->
                if(!r.editable||r.value.isBlank()||r.value.length>500||!seen.add(identity(r.value))){skipped++;null}
                else r.copy(source=null,preferred=target==null&&r.preferred)
            }.also{require(it.size<=40){"Unsupported transfer size."}}
        }
        val phones=additions("TEL");val emails=additions("EMAIL")
        val data=(target?:Card(name=source.name,org=source.org)).copy(
            phoneEdits=target?.let{LabeledValues.rows(it,"TEL")}.orEmpty()+phones,
            emailEdits=target?.let{LabeledValues.rows(it,"EMAIL")}.orEmpty()+emails)
        return Plan(data,phones,emails,skipped)
    }
    fun verifyDestination(destination:String,latest:List<Book>):String {
        require(destination.isNotBlank()&&latest.count{it.href==destination}==1){"Unsupported destination. Refresh address books."}
        return destination
    }
    fun verify(saved:Card,latest:List<Card>):Card{
        val found=latest.singleOrNull{it.href==saved.href&&it.uid==saved.uid&&it.etag==saved.etag}
        require(found!=null&&eligible(found)&&saved.etag.isNotBlank()){"Contact changed elsewhere. Refresh before editing."}
        return found
    }
}
