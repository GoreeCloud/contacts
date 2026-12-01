package com.goreecloud.contacts.dav
import org.junit.Assert.*
import org.junit.Test
class OfflineEnvelopeTest {
 @Test fun authenticatedRoundTripAndRandomness(){
    val data="synthetic contact only".toByteArray();val password="fixture-passphrase".toCharArray()
    val one=OfflineEnvelope.seal(data,password);val two=OfflineEnvelope.seal(data,password)
    assertFalse(one.contentEquals(two))
    assertFalse(String(one,Charsets.ISO_8859_1).contains("synthetic contact only"))
    assertArrayEquals(data,OfflineEnvelope.open(one,password))
    val wrong="different-passphrase".toCharArray()
    assertThrows(javax.crypto.AEADBadTagException::class.java){OfflineEnvelope.open(one,wrong)}
    val tampered=one.clone();tampered[tampered.lastIndex]=(tampered.last().toInt() xor 1).toByte()
    assertThrows(javax.crypto.AEADBadTagException::class.java){OfflineEnvelope.open(tampered,password)}
    assertThrows(IllegalArgumentException::class.java){OfflineEnvelope.open(byteArrayOf(1,2,3),password)}
    assertThrows(IllegalArgumentException::class.java){OfflineEnvelope.seal(data,"short".toCharArray())}
 }
}
