package com.goreecloud.contacts.dav

/** One conditional group write; only ordinary UUID member properties are supported. */
object GroupMembership {
    private val uid=Regex("[A-Za-z0-9._@+-]{1,200}")
    fun eligibleGroup(g:Card):Boolean {
        if(!g.group||g.archived||g.trashed||!uid.matches(g.uid)||g.href.isBlank()||g.etag.isBlank())return false
        val key=if(Cards.values(g.raw,"KIND")==listOf("group")&&Cards.values(g.raw,"X-ADDRESSBOOKSERVER-KIND").isEmpty())"MEMBER"
        else if(Cards.values(g.raw,"X-ADDRESSBOOKSERVER-KIND")==listOf("group")&&Cards.values(g.raw,"KIND").isEmpty())"X-ADDRESSBOOKSERVER-MEMBER" else return false
        val lines=Cards.lines(g.raw).filter{Cards.key(it) in setOf("MEMBER","X-ADDRESSBOOKSERVER-MEMBER")}
        return lines.all{it.startsWith(key+":urn:uuid:")&&uid.matches(it.substringAfter(":urn:uuid:"))}&&
            lines.map{it.substringAfter(":urn:uuid:")}==g.members&&g.members.distinct().size==g.members.size
    }
    fun actions(cards:List<Card>,groups:List<Card>)=if(cards.any(ContactTransfer::eligible)&&groups.any(::eligibleGroup))listOf("group-add" to "Add to group","group-remove" to "Remove from group")else emptyList()
    fun plan(selected:List<Card>,saved:Card,fresh:List<Card>,action:String):BulkManage.Change{
        require(action in listOf("group-add","group-remove")&&selected.size in 1..BulkManage.LIMIT&&selected.map{it.href}.distinct().size==selected.size&&selected.map{it.uid}.distinct().size==selected.size){"Unsupported group selection."}
        val group=fresh.singleOrNull{it.href==saved.href&&it.uid==saved.uid&&it.etag==saved.etag}
        require(group!=null&&eligibleGroup(saved)&&eligibleGroup(group)){"Contact changed elsewhere. Refresh before editing."}
        val members=selected.map{
            val current=ContactTransfer.verify(it,fresh)
            require(uid.matches(current.uid)&&fresh.count{c->c.uid==current.uid}==1){"Unsupported or ambiguous member UID."}
            current.uid
        }.toSet()
        val next=if(action=="group-add")(group.members+members).distinct() else group.members.filterNot{it in members}
        return BulkManage.Change(group,group.copy(members=next))
    }
}
