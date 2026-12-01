package com.goreecloud.contacts.dav
import org.junit.Assert.*
import org.junit.Test
class ContactShareTest{
    private val card=Cards.parse("BEGIN:VCARD\r\nVERSION:3.0\r\nUID:private-uid\r\nFN:Example\r\nN:Example;;;;\r\nEMAIL:fixture@example.invalid\r\nTEL:1234567\r\nORG:Fixture Org\r\nNOTE:secret\r\nBDAY:2000-01-01\r\nADR:;;secret address;;;;\r\nX-GOREECLOUD-FAVORITE:TRUE\r\nEND:VCARD\r\n")
    @Test fun defaultMinimal(){val raw=ContactShare.encode(card).toString(Charsets.UTF_8);assertEquals("Example",Cards.parse(raw).name);for(s in listOf("private-uid","EMAIL:","TEL:","ORG:","NOTE:","BDAY:","ADR:","X-GOREECLOUD"))assertFalse(raw.contains(s));assertNotEquals(Cards.parse(raw).uid,Cards.parse(ContactShare.encode(card).toString(Charsets.UTF_8)).uid)}
    @Test fun explicitFields(){val p=Cards.parse(ContactShare.encode(card,ShareFields(email=true,org=true)).toString(Charsets.UTF_8));assertEquals(card.email,p.email);assertTrue(p.phone.isEmpty());assertEquals(card.org,p.org);assertEquals("",p.note);assertThrows(IllegalArgumentException::class.java){ContactShare.encode(card.copy(group=true))}}
}
