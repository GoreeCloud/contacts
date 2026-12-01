package com.goreecloud.contacts.dav
import org.junit.Test
import org.junit.Assert.*
class BookExportTest {
    private val contact=Cards.parse("BEGIN:VCARD\nVERSION:3.0\nUID:a\nFN:Fixture\nNOTE:private\nTEL;TYPE=HOME:123\nEND:VCARD\n","/alice/book/a.vcf")
    private val group=Cards.parse("BEGIN:VCARD\r\nVERSION:3.0\r\nUID:g\r\nFN:Family\r\nX-ADDRESSBOOKSERVER-KIND:group\r\nX-ADDRESSBOOKSERVER-MEMBER:urn:uuid:a\r\nEND:VCARD\r\n","/alice/book/g.vcf")
    @Test fun preservesFieldsAndGroups(){val s=BookExport.encode(listOf(contact,group)).toString(Charsets.UTF_8);assertTrue(s.contains("NOTE:private\r\nTEL;TYPE=HOME:123"));assertTrue(s.contains("END:VCARD\r\nBEGIN:VCARD"));assertTrue(s.contains("X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:a"))}
    @Test fun rejectsPartialAndDuplicate(){for(cards in listOf(emptyList(),listOf(contact,contact),listOf(contact.copy(raw="BEGIN:VCARD\nEND:VCARD")),listOf(contact.copy(raw=contact.raw+group.raw))))assertThrows(IllegalArgumentException::class.java){BookExport.encode(cards)}}
    @Test fun encryptedBackupPreservesAllRecords(){
        val password="fixture-backup-only".toCharArray()
        val envelope=BookExport.encrypted(listOf(contact,group),password)
        assertFalse(envelope.toString(Charsets.ISO_8859_1).contains("NOTE:private"))
        assertArrayEquals(BookExport.encode(listOf(contact,group)),OfflineEnvelope.open(envelope,password))
        assertThrows(javax.crypto.AEADBadTagException::class.java){OfflineEnvelope.open(envelope,"wrong-passphrase".toCharArray())}
        assertThrows(IllegalArgumentException::class.java){BookExport.encrypted(listOf(contact,contact),password)}
    }
}
