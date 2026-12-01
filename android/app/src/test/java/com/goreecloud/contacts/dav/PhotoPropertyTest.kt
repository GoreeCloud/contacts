package com.goreecloud.contacts.dav
import org.junit.Assert.*
import org.junit.Test
class PhotoPropertyTest {
    // Signature-only synthetic bytes for property validation, not a decodable photo.
    private val jpeg="/9j/2Q=="
    private fun card(photo:String,version:String="3.0")="BEGIN:VCARD\r\nVERSION:$version\r\nUID:fixture\r\nFN:Fixture\r\nN:Fixture;;;;\r\n$photo\r\nEND:VCARD\r\n"
    @Test fun embeddedFormatsAndLimits(){
        assertEquals(jpeg,PhotoProperty.parseLine("PHOTO;TYPE=JPEG;ENCODING=b:$jpeg")?.base64)
        assertEquals(jpeg,PhotoProperty.parseLine("PHOTO:data:image/jpeg;base64,$jpeg")?.base64)
        assertNull(PhotoProperty.parseLine("PHOTO:https://example.invalid/photo.jpg"))
        assertNull(PhotoProperty.parseLine("PHOTO;ENCODING=b;TYPE=JPEG:AAAA"))
        assertNull(PhotoProperty.parseLine("PHOTO;ENCODING=b;TYPE=JPEG:"+"A".repeat(140000)))
    }
    @Test fun preservesReplacesAndRemoves(){
        val old=Cards.parse(card("PHOTO:https://example.invalid/photo.jpg"))
        assertTrue(Cards.encode(old.copy(name="Changed"),old).contains("PHOTO:https://example.invalid/photo.jpg"))
        assertFalse(Cards.lines(Cards.encode(old.copy(photoEdit=""),old)).any{Cards.key(it)=="PHOTO"})
        val changed=Cards.encode(old.copy(photoEdit=jpeg),old)
        assertEquals(jpeg,PhotoProperty.fromRaw(changed)?.base64)
        val v4=Cards.parse(card("PHOTO:https://example.invalid/photo.jpg","4.0"))
        assertThrows(IllegalArgumentException::class.java){Cards.encode(v4.copy(photoEdit=jpeg),v4)}
        assertThrows(IllegalArgumentException::class.java){CardImport.parse(card("PHOTO:data:image/jpeg;base64,$jpeg","4.0").toByteArray())}
    }
    @Test fun ambiguousAndEncodedImport(){
        assertNull(PhotoProperty.fromRaw(card("PHOTO;ENCODING=b;TYPE=JPEG:$jpeg\r\nPHOTO;ENCODING=b;TYPE=JPEG:$jpeg")))
        assertEquals(jpeg,PhotoProperty.fromRaw(CardImport.parse(card("PHOTO;ENCODING=b;TYPE=JPEG:$jpeg").toByteArray()).raw)?.base64)
        assertFalse(PhotoProperty.importEncodingAllowed("NOTE;ENCODING=b:AAAA"))
    }
    @Test fun selectedFieldShareNeverIncludesPhoto(){
        val old=Cards.parse(card("PHOTO;ENCODING=b;TYPE=JPEG:$jpeg"))
        assertEquals(jpeg,PhotoProperty.fromRaw(old.raw)?.base64)
        assertFalse(Cards.lines(Cards.encode(Card(name=old.name),null)).any{Cards.key(it)=="PHOTO"})
    }
}
