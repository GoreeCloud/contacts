package com.goreecloud.contacts.dav

import java.util.Base64

/** Only embedded, bounded JPEG/PNG data is eligible for rendering. URI properties remain opaque. */
object PhotoProperty {
    const val MAX_BYTES=96*1024
    private const val MAX_BASE64=((MAX_BYTES+2)/3)*4
    data class Embedded(val mime:String,val base64:String)
    fun parseLine(line:String):Embedded? {
        if(line.length>MAX_BASE64+100 || Cards.key(line)!="PHOTO")return null
        val prefix=line.substringBefore(':').uppercase(java.util.Locale.ROOT)
        val value=line.substringAfter(':',"")
        val photo=when {
            prefix=="PHOTO;ENCODING=B;TYPE=JPEG" || prefix=="PHOTO;TYPE=JPEG;ENCODING=B" -> Embedded("image/jpeg",value)
            prefix=="PHOTO;ENCODING=B;TYPE=PNG" || prefix=="PHOTO;TYPE=PNG;ENCODING=B" -> Embedded("image/png",value)
            prefix in setOf("PHOTO","PHOTO;VALUE=URI") && value.startsWith("data:image/jpeg;base64,") -> Embedded("image/jpeg",value.substringAfter(','))
            prefix in setOf("PHOTO","PHOTO;VALUE=URI") && value.startsWith("data:image/png;base64,") -> Embedded("image/png",value.substringAfter(','))
            else -> return null
        }
        return photo.takeIf{bytes(it)!=null}
    }
    fun bytes(photo:Embedded):ByteArray? {
        if(photo.base64.length !in 4..MAX_BASE64 || photo.base64.length%4!=0)return null
        val b=try{Base64.getDecoder().decode(photo.base64)}catch(_:IllegalArgumentException){return null}
        if(b.size>MAX_BYTES)return null
        val signature=when(photo.mime){
            "image/jpeg"->b.size>=4&&b[0]==0xff.toByte()&&b[1]==0xd8.toByte()&&b[2]==0xff.toByte()
            "image/png"->b.size>=8&&b.copyOfRange(0,8).contentEquals(byteArrayOf(0x89.toByte(),0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a))
            else->false
        }
        return b.takeIf{signature}
    }
    fun fromRaw(raw:String):Embedded? {
        val photos=Cards.lines(raw).filter{Cards.key(it)=="PHOTO"}
        return photos.singleOrNull()?.let(::parseLine)
    }
    // null = preserve original property verbatim; empty = remove; nonempty = replace.
    fun line(value:String,version:String):String? {
        if(value.isEmpty())return null
        require(bytes(Embedded("image/jpeg",value))!=null){"Unsupported contact photo."}
        require(version=="3.0"){"Unsupported photo replacement in vCard 4.0 on this server."}
        return "PHOTO;ENCODING=b;TYPE=JPEG:"+value
    }
    fun importEncodingAllowed(line:String):Boolean {
        val head=line.substringBefore(':')
        if(!Regex(";(?:CHARSET|ENCODING)=",RegexOption.IGNORE_CASE).containsMatchIn(head))return true
        return parseLine(line)!=null
    }
}
