package com.goreecloud.contacts.dav

object BookExport {
    fun encrypted(cards:List<Card>,password:CharArray):ByteArray {
        val data=encode(cards)
        return try{OfflineEnvelope.seal(data,password)}finally{data.fill(0)}
    }
    fun encode(cards:List<Card>):ByteArray {
        require(cards.isNotEmpty()){"No entries to export."}
        val seen=mutableSetOf<String>()
        val out=java.io.ByteArrayOutputStream()
        cards.forEach { c ->
            require(c.href.isNotBlank()&&seen.add(c.href)){"Duplicate or missing resource identity."}
            val raw=c.raw
            require(!raw.contains('\u0000')&&!Regex("\\r(?!\\n)").containsMatchIn(raw)){"Unsupported vCard export data."}
            val lines=Cards.lines(raw)
            require(lines.firstOrNull()?.equals("BEGIN:VCARD",true)==true&&lines.lastOrNull()?.equals("END:VCARD",true)==true&&lines.count{Cards.key(it) in setOf("BEGIN","END")}==2&&Cards.values(raw,"UID").let{it.size==1&&it[0].isNotBlank()}&&Cards.values(raw,"VERSION").firstOrNull() in setOf("3.0","4.0")){"Incomplete or unsupported vCard; export cancelled."}
            val normalized=raw.replace(Regex("\\r?\\n"),"\r\n").trimEnd('\r','\n')+"\r\n"
            val bytes=normalized.toByteArray(Charsets.UTF_8)
            require(out.size()+bytes.size<=16*1024*1024){"Address book exceeds export limit."}
            out.write(bytes)
        }
        return out.toByteArray()
    }
}
