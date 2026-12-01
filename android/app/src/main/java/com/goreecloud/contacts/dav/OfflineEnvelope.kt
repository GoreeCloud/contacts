package com.goreecloud.contacts.dav

import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/** Versioned, bounded authenticated encryption foundation. No persistence, credentials, or network. */
object OfflineEnvelope {
    private val magic=byteArrayOf(0x47,0x43,0x43,0x01)
    const val MAX_BYTES=16*1024*1024
    const val ITERATIONS=600_000
    private const val HEADER=32
    private const val TAG=16
    private fun key(password:CharArray,salt:ByteArray):ByteArray {
        require(password.size in 12..256){"Enter a backup passphrase of 12–256 characters."}
        val spec=PBEKeySpec(password,salt,ITERATIONS,256)
        return try{SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded}finally{spec.clearPassword()}
    }
    fun seal(data:ByteArray,password:CharArray):ByteArray{
        require(data.size in 1..MAX_BYTES){"Unsupported snapshot size."}
        val random=SecureRandom()
        val salt=ByteArray(16).also(random::nextBytes)
        val nonce=ByteArray(12).also(random::nextBytes)
        val header=magic+salt+nonce
        val bytes=key(password,salt)
        return try{
            val cipher=Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE,SecretKeySpec(bytes,"AES"),GCMParameterSpec(128,nonce))
            cipher.updateAAD(header)
            header+cipher.doFinal(data)
        }finally{bytes.fill(0)}
    }
    fun open(envelope:ByteArray,password:CharArray):ByteArray{
        require(envelope.size in (HEADER+TAG+1)..(HEADER+MAX_BYTES+TAG)&&envelope.copyOfRange(0,4).contentEquals(magic)){"Unsupported snapshot format."}
        val header=envelope.copyOfRange(0,HEADER)
        val bytes=key(password,header.copyOfRange(4,20))
        return try{
            val cipher=Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE,SecretKeySpec(bytes,"AES"),GCMParameterSpec(128,header.copyOfRange(20,HEADER)))
            cipher.updateAAD(header)
            cipher.doFinal(envelope,HEADER,envelope.size-HEADER)
        }finally{bytes.fill(0)}
    }
}
