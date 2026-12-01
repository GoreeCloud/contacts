package com.goreecloud.contacts.dav

import org.junit.Test
import org.junit.Assert.*
import java.nio.file.Files

class OfflineDirectoryTest {
    private val book="/fixture/book/"
    private val raw="BEGIN:VCARD\r\nVERSION:3.0\r\nUID:a\r\nFN:Élodie Example\r\nORG:Fixture lab\r\nTEL:+1 205 555 0100\r\nEMAIL:fixture@example.invalid\r\nNOTE:private synthetic note\r\nEND:VCARD\r\n"
    private val contact=Cards.parse(raw,book+"a.vcf","\"1\"")
    private fun snapshot()=OfflineDirectory.capture("fixture",book,"Fixture book",1700000000000L,listOf(contact,contact.copy(href=book+"b.vcf",archived=true),contact.copy(href=book+"c.vcf",trashed=true),contact.copy(href=book+"g.vcf",group=true)))
    @Test fun dataMinimizationAndSearch(){
        val snap=snapshot()
        assertEquals(1,snap.contacts.size)
        assertEquals("Élodie Example",snap.contacts.single().name)
        assertEquals("Fixture lab",snap.contacts.single().organization)
        assertEquals(snap.contacts,OfflineDirectory.search(snap,"elodie"))
        assertEquals(snap.contacts,OfflineDirectory.search(snap,"2055550100"))
        assertEquals(snap.contacts,OfflineDirectory.search(snap,"fixture@example.invalid"))
        assertTrue(OfflineDirectory.search(snap,"private synthetic note").isEmpty())
        val encoded=OfflineDirectory.encode(snap)
        assertFalse(encoded.toString(Charsets.UTF_8).contains("private synthetic note"))
        assertFalse(encoded.toString(Charsets.UTF_8).contains("BEGIN:VCARD"))
        assertEquals(snap,OfflineDirectory.decode(encoded,"fixture"))
        assertThrows(IllegalArgumentException::class.java){OfflineDirectory.decode(encoded,"other")}
        assertThrows(IllegalArgumentException::class.java){OfflineDirectory.decode(encoded+byteArrayOf(1),"fixture")}
        assertThrows(IllegalArgumentException::class.java){OfflineDirectory.decode(encoded.copyOf(encoded.size-1),"fixture")}
    }
    @Test fun encryptedStoreIsExplicitAndPersistent(){
        val dir=Files.createTempDirectory("gc-offline-fixture").toFile()
        try{
            val store=OfflineStore(dir);val snap=snapshot();val pass="fixture-offline-only".toCharArray()
            assertFalse(store.exists())
            store.save(snap,pass)
            assertTrue(store.available())
            val files=dir.listFiles()!!.toList();assertEquals(1,files.size)
            val bytes=files.single().readBytes()
            assertFalse(bytes.toString(Charsets.ISO_8859_1).contains("fixture@example.invalid"))
            assertEquals(snap,OfflineStore(dir).unlock("fixture",pass))
            assertThrows(IllegalArgumentException::class.java){store.unlock("other",pass)}
            assertThrows(IllegalArgumentException::class.java){store.unlock("fixture","wrong-passphrase".toCharArray())}
            assertThrows(IllegalArgumentException::class.java){store.save(snap,pass)}
            assertArrayEquals(bytes,files.single().readBytes())
            val corrupted=bytes.copyOf();corrupted[corrupted.lastIndex]=(corrupted.last().toInt() xor 1).toByte()
            files.single().writeBytes(corrupted)
            assertThrows(IllegalArgumentException::class.java){store.unlock("fixture",pass)}
            store.remove();assertFalse(store.exists());assertTrue(dir.listFiles()!!.isEmpty())
        }finally{dir.deleteRecursively()}
    }
    @Test fun validatesScopeAndBounds(){
        assertThrows(IllegalArgumentException::class.java){OfflineDirectory.capture("other",book,"Fixture",1,listOf(contact))}
        assertThrows(IllegalArgumentException::class.java){OfflineDirectory.capture("fixture",book,"Fixture",1,listOf(contact.copy(href="/other/book/a.vcf")))}
        assertThrows(IllegalArgumentException::class.java){OfflineDirectory.capture("fixture",book,"Fixture",1,listOf(contact,contact))}
        assertThrows(IllegalArgumentException::class.java){OfflineDirectory.encode(snapshot().copy(contacts=List(5001){snapshot().contacts.single()}))}
        assertThrows(IllegalArgumentException::class.java){OfflineDirectory.encode(snapshot().copy(contacts=listOf(OfflineContact("x".repeat(4097),"",emptyList(),emptyList()))))}
        val empty=OfflineDirectory.capture("fixture",book,"Fixture",1,emptyList())
        assertEquals(empty,OfflineDirectory.decode(OfflineDirectory.encode(empty),"fixture"))
    }
}
