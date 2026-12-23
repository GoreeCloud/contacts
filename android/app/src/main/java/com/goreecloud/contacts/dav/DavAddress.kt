package com.goreecloud.contacts.dav

import java.net.URI
import java.nio.ByteBuffer
import java.nio.CharBuffer
import java.nio.charset.CharacterCodingException

/**
 * Addresses of address books and contacts on the server. Other apps name files freely: with spaces, "@", accents.
 * Each name is decoded once, checked, and written again in one single form, so two spellings of one contact are equal.
 * The web app (web/src/address.js) and its gateway follow the same rule; web/src/address-vectors.txt tests all three.
 */
internal object DavAddress {
    private const val REFUSED="The server listed an address this app can't use safely. Nothing was loaded or changed."
    private const val PLAIN="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_.-~"
    private val encoded=Regex("%[0-9A-Fa-f]{2}")

    fun safeName(raw:String):String? {
        val bytes=java.io.ByteArrayOutputStream();var i=0
        while(i<raw.length) {
            if(raw[i]=='%') {
                val hex=if(i+3<=raw.length)raw.substring(i,i+3) else return null
                if(!encoded.matches(hex))return null
                bytes.write(hex.substring(1).toInt(16));i+=3
            } else {
                val point=raw.codePointAt(i)
                if(point in 0xD800..0xDFFF)return null
                bytes.write(String(Character.toChars(point)).toByteArray(Charsets.UTF_8));i+=Character.charCount(point)
            }
        }
        if(bytes.size() !in 1..255)return null
        // A new decoder reports malformed text instead of replacing it.
        val name=try{Charsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes.toByteArray())).toString()}catch(_:CharacterCodingException){return null}
        if(name=="."||name==".."||name.any{it=='/'||it=='\\'||it<' '||it in '\u007f'..'\u009f'}||encoded.containsMatchIn(name))return null
        return encode(name)
    }
    private fun encode(name:String):String {
        val bytes=Charsets.UTF_8.newEncoder().encode(CharBuffer.wrap(name));val out=StringBuilder()
        while(bytes.hasRemaining()) {
            val b=bytes.get().toInt() and 0xff
            if(b<0x80&&b.toChar() in PLAIN)out.append(b.toChar()) else out.append('%').append("0123456789ABCDEF"[b shr 4]).append("0123456789ABCDEF"[b and 15])
        }
        return out.toString()
    }
    fun path(origin:URI,root:String,href:String):String {
        // Works on the text itself. An address parser would resolve dots or fail on characters that a server left unencoded.
        val start=origin.scheme+"://"+origin.rawAuthority
        val text=href.trim(' ','\t','\r','\n')
        val path=if(text.startsWith("$start/"))text.substring(start.length) else text
        require(path.startsWith(root)&&path.none{it=='?'||it=='#'}){REFUSED}
        val parts=path.substring(root.length).split('/')
        if(parts.size==1&&parts[0].isEmpty())return root
        require(parts.size==2){REFUSED}
        val book=requireNotNull(safeName(parts[0])){REFUSED}
        val item=if(parts[1].isEmpty())"" else requireNotNull(safeName(parts[1])){REFUSED}
        return "$root$book/$item"
    }
    /** A book without a display name is shown by its readable address. */
    fun readableName(href:String):String {
        val raw=href.trimEnd('/').substringAfterLast('/')
        val bytes=java.io.ByteArrayOutputStream();var i=0
        while(i<raw.length){if(raw[i]=='%'&&i+3<=raw.length){bytes.write(raw.substring(i+1,i+3).toInt(16));i+=3}else{bytes.write(raw[i].code);i++}}
        return bytes.toByteArray().toString(Charsets.UTF_8)
    }
}
