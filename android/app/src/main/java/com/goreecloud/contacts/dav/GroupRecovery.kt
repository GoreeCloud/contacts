package com.goreecloud.contacts.dav

/** A group recovery is a separate, reviewed create-only operation, not a membership edit. */
data class GroupRecoveryPlan(val group:Card,val members:List<Card>,val status:String){
    val ready get()=status=="Ready"
}
object GroupRecovery {
    private val uid=Regex("[A-Za-z0-9._@+-]{1,200}")
    private val strongTag=Regex("\"[^\"\\r\\n]{1,512}\"")
    const val MAX_BYTES=64*1024
    const val MAX_MEMBERS=50
    fun parse(raw:String):Card{
        require(raw.toByteArray(Charsets.UTF_8).size in 1..MAX_BYTES&&
            !raw.any{it.code in 0..8||it.code in 11..12||it.code in 14..31||it.code==127||it.code in 0x202A..0x202E||it.code in 0x2066..0x2069}&&
            !Regex("\\r(?!\\n)").containsMatchIn(raw)){"Unsupported group record."}
        val lines=Cards.lines(raw)
        require(lines.firstOrNull()=="BEGIN:VCARD"&&lines.lastOrNull()=="END:VCARD"){"Unsupported group boundaries."}
        val version=Cards.values(raw,"VERSION").singleOrNull()
        val kind=when(version){"3.0"->"X-ADDRESSBOOKSERVER-KIND";"4.0"->"KIND";else->throw IllegalArgumentException("Unsupported group version.")}
        val member=if(version=="3.0")"X-ADDRESSBOOKSERVER-MEMBER" else "MEMBER"
        val allowed=setOf("BEGIN","END","VERSION","UID","FN","N","NOTE","REV","PRODID",kind,member)
        require(lines.all{':' in it&&it.substringBefore(':') in allowed}&&
            lines.filterNot{it.startsWith(member+":")}.groupingBy{it.substringBefore(':')}.eachCount().values.all{it==1}&&
            lines.contains(kind+":group")){"Unsupported group properties."}
        val group=Cards.parse(raw)
        require(group.group&&uid.matches(group.uid)&&lines.contains("UID:"+group.uid)&&
            Cards.values(raw,"FN").size==1&&group.name.isNotBlank()&&group.name.length<=300&&group.name.none{it.isISOControl()}){"Unsupported group identity."}
        val members=lines.filter{it.startsWith(member+":")}.map{
            val prefix=member+":urn:uuid:"
            require(it.startsWith(prefix)&&uid.matches(it.removePrefix(prefix))){"Unsupported group member."}
            it.removePrefix(prefix)
        }
        require(members.size<=MAX_MEMBERS&&members.distinct().size==members.size&&group.uid !in members&&members==group.members){"Unsupported group membership."}
        return group
    }
    private fun memberIdentity(card:Card,id:String):Boolean{
        val kinds=Cards.values(card.raw,"KIND")+Cards.values(card.raw,"X-ADDRESSBOOKSERVER-KIND")
        return Cards.values(card.raw,"UID")==listOf(id)&&kinds.size<=1&&kinds.all{it.equals("individual",true)}&&
            Cards.lines(card.raw).none{Cards.key(it) in setOf("MEMBER","X-ADDRESSBOOKSERVER-MEMBER")}
    }
    fun preview(groups:List<Card>,fresh:List<Card>):List<GroupRecoveryPlan>{
        val byUid=fresh.groupBy{it.uid};val byHref=fresh.groupingBy{it.href}.eachCount()
        return groups.map{g->
            val group=parse(g.raw)
            if(byUid[group.uid].orEmpty().isNotEmpty())GroupRecoveryPlan(group,emptyList(),"Skip existing UID")
            else{
                val members=group.members.mapNotNull{id->
                    byUid[id]?.singleOrNull()?.takeIf{ContactTransfer.eligible(it)&&strongTag.matches(it.etag)&&byHref[it.href]==1&&memberIdentity(it,id)}
                }
                if(members.size!=group.members.size)GroupRecoveryPlan(group,emptyList(),"Blocked: missing, ambiguous, inactive or unverified members")
                else GroupRecoveryPlan(group,members,"Ready")
            }
        }
    }
    fun verify(plan:GroupRecoveryPlan,fresh:List<Card>):Card{
        val latest=preview(listOf(plan.group),fresh).single()
        require(plan.ready&&latest.ready&&latest.group==plan.group&&latest.members==plan.members){"Contact changed elsewhere. Reopen backup and review group members."}
        return latest.group
    }
    fun confirmed(group:Card,latest:List<Card>):Boolean{
        val found=latest.filter{it.uid==group.uid}.singleOrNull()?:return false
        val validated=try{parse(found.raw)}catch(_:IllegalArgumentException){return false}
        return found.group&&found.name==validated.name&&found.members==validated.members&&validated.uid==group.uid&&validated.name==group.name&&validated.members.size==group.members.size&&validated.members.toSet()==group.members.toSet()
    }
}
