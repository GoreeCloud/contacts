package com.goreecloud.contacts.dav
import org.junit.Assert.*
import org.junit.Test
class CardImportTest {
    private val fixture="BEGIN:VCARD\nVERSION:3.0\nUID:fixture\nFN:Álvaro\nN:Example;Álvaro;;;\nTEL;TYPE=HOME:1234567\nNOTE:private\nEND:VCARD\n"
    @Test fun preservation(){val card=CardImport.parse(fixture.toByteArray());assertEquals("Álvaro",card.name);assertTrue(card.raw.contains("TEL;TYPE=HOME:1234567\r\nNOTE:private"));assertThrows(IllegalArgumentException::class.java){CardImport.assertNew(card,listOf(Card(uid="fixture")))};CardImport.assertNew(card,listOf(Card(uid="other")));val path=CardImport.path("/alice/book/",card.uid);assertTrue(path.matches(Regex("/alice/book/import-[a-f0-9]{64}\\.vcf")));assertEquals(path,CardImport.path("/alice/book/",card.uid))}
    @Test fun rejection(){for(s in listOf(fixture+fixture,fixture.replace("UID:fixture\n",""),fixture.replace("FN:Álvaro","FN:a\nFN:b"),fixture.replace("NOTE:private","KIND:group"),fixture.replace("NOTE:private","NOTE;ENCODING=QUOTED-PRINTABLE:a"),fixture.replace("NOTE:private","NOTE:\u202Eabc"),fixture.replace("NOTE:private","garbage")))assertThrows(IllegalArgumentException::class.java){CardImport.parse(s.toByteArray())};assertThrows(IllegalArgumentException::class.java){CardImport.parse(ByteArray(CardImport.LIMIT+1))};assertThrows(IllegalArgumentException::class.java){CardImport.parse(byteArrayOf(-1))};assertThrows(IllegalArgumentException::class.java){CardImport.readBounded(java.io.ByteArrayInputStream(ByteArray(CardImport.LIMIT+1)))}}
}
