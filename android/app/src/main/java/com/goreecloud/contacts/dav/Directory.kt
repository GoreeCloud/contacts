package com.goreecloud.contacts.dav

import java.text.Normalizer
import java.util.Locale

object Directory {
    fun normalized(s:String)=Normalizer.normalize(s,Normalizer.Form.NFKD).replace(Regex("\\p{M}"),"").lowercase(Locale.ROOT).trim()
    fun phoneKey(s:String):String {
        val p=s.trim().replaceFirst(Regex("^tel:",RegexOption.IGNORE_CASE),"")
        if(!p.matches(Regex("\\+?[0-9().\\s-]+")))return ""
        return p.filter{it in '0'..'9'}.takeIf{it.length in 7..15}.orEmpty()
    }
    fun duplicates(cards:List<Card>):Set<String> {
        val owners=mutableMapOf<String,String>()
        val duplicates=mutableSetOf<String>()
        for(c in cards) {
            if(c.group||c.archived||c.trashed||c.href.isBlank())continue
            val keys=(c.email.map{v->v.trim().replaceFirst(Regex("^mailto:",RegexOption.IGNORE_CASE),"").lowercase(Locale.ROOT).let{e->if(e.matches(Regex("[^\\s@]+@[^\\s@]+")))"e:"+e else ""}}+
                c.phone.map{phoneKey(it).let{p->if(p.isNotEmpty())"p:"+p else ""}}).filter{it.isNotEmpty()}.toSet()
            for(k in keys){val first=owners.putIfAbsent(k,c.href);if(first!=null&&first!=c.href){duplicates.add(first);duplicates.add(c.href)}}
        }
        return duplicates
    }
    fun select(cards:List<Card>,query:String="",scope:String="all",mode:String="any",sort:String="name"):List<Card> {
        val members=if(scope.startsWith("g:"))cards.find{it.group&&it.href==scope.removePrefix("g:")}?.members.orEmpty().toSet() else emptySet()
        val dup=if(mode=="duplicates")duplicates(cards) else emptySet()
        val q=normalized(query);val digits=phoneKey(query)
        val results=cards.filter{c->
            val inScope=if(scope=="groups")c.group else !c.group&&(if(scope=="trash")c.trashed else !c.trashed&&(if(scope=="archive")c.archived else !c.archived))&&(scope!="favorites"||c.favorite)&&(!scope.startsWith("g:")||c.uid in members)
            val matchesMode=scope=="groups"||when(mode){"phone"->c.phone.any{it.isNotBlank()};"email"->c.email.any{it.isNotBlank()};"duplicates"->c.href in dup;else->true}
            inScope&&matchesMode&&(q.isEmpty()||(listOf(c.name,c.org,c.nickname,c.title)+c.email+c.phone).any{normalized(it).contains(q)}||digits.isNotEmpty()&&c.phone.any{phoneKey(it).contains(digits)})
        }
        val names=compareBy<Card>{normalized(it.name)}.thenBy{it.href}
        return when(sort){"reverse"->results.sortedWith(names.reversed());"org"->results.sortedWith(compareBy<Card>{normalized(it.org).isEmpty()}.thenBy{normalized(it.org)}.then(names));else->results.sortedWith(names)}
    }
}
