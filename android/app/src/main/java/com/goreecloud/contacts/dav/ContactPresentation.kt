package com.goreecloud.contacts.dav

import java.util.Locale

object ContactPresentation {
    /** Display-only label: the full book name and href remain the authoritative identity. */
    fun bookLabel(name:String):String = name.trim().trimEnd('/').substringAfterLast('/').ifBlank{"Address book"}
    fun hasProfile(c:Card):Boolean = listOf(c.org,c.nickname,c.title,c.birthday,c.anniversary).any{it.isNotBlank()} || c.websites.any{it.isNotBlank()}

    // Keep the existing normalized directory ordering; never reorder the server data.
    fun section(name:String):String {
        val normalized=Directory.normalized(name)
        val first=normalized.codePoints().findFirst().orElse(-1)
        return if(first>=0 && Character.isLetter(first)) String(Character.toChars(first)).uppercase(Locale.ROOT) else "#"
    }
    /** First visible index for each section; preserves current filtered sort order. */
    fun sectionStarts(cards:List<Card>,sort:String):Map<String,Int> {
        if(sort=="org")return emptyMap()
        val starts=linkedMapOf<String,Int>()
        cards.forEachIndexed{index,card->starts.putIfAbsent(section(card.name),index)}
        return starts
    }
    fun initials(name:String):String = name.trim().split(Regex("\\s+")).filter{it.isNotEmpty()}.take(2)
        .joinToString(""){String(Character.toChars(it.codePointAt(0))).uppercase(Locale.ROOT)}
        .ifBlank{"?"}
    fun primaryLine(card:Card):String = if(card.group) "${card.members.size} members" else
        LabeledValues.rows(card,"TEL").firstOrNull{it.preferred&&it.value.isNotBlank()}?.value ?: card.phone.firstOrNull{it.isNotBlank()} ?: LabeledValues.rows(card,"EMAIL").firstOrNull{it.preferred&&it.value.isNotBlank()}?.value ?: card.email.firstOrNull{it.isNotBlank()} ?: card.org.ifBlank{"Contact"}
    // No extensions, USSD, pauses, URI parameters, or arbitrary intent schemes.
    fun dialNumber(raw:String):String? {
        if(raw.any{it.isISOControl()})return null
        val value=raw.trim().replaceFirst(Regex("^tel:",RegexOption.IGNORE_CASE),"")
        if(!value.matches(Regex("\\+?[0-9(). -]{3,32}")))return null
        val digits=value.filter{it in '0'..'9'}
        if(digits.length !in 3..15)return null
        return (if(value.startsWith("+"))"+" else "")+digits
    }
    fun emailAddress(raw:String):String? {
        if(raw.any{it.isISOControl()})return null
        val v=raw.trim().replaceFirst(Regex("^mailto:",RegexOption.IGNORE_CASE),"")
        return v.takeIf{it.length<=254&&it.matches(Regex("[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,63}"))}
    }
}
