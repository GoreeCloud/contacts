package com.goreecloud.contacts.dav
import org.junit.Assert.*
import org.junit.Test
class ContactTransferTest {
 private fun card(uid:String,body:String)=Cards.parse("BEGIN:VCARD\r\nVERSION:3.0\r\nUID:$uid\r\nFN:$uid\r\nN:$uid;;;;\r\n"+body+"\r\nEND:VCARD\r\n","/book/$uid.vcf","\"rev\"")
 @Test fun copyOnlySelectedFields(){
    val source=card("source","TEL;TYPE=CELL,PREF:5550101234\r\nEMAIL;TYPE=WORK:a@example.invalid\r\nNOTE:private\r\nORG:Fixture\r\nX-GOREECLOUD-FAVORITE:TRUE\r\nitem1.TEL;TYPE=VOICE:123")
    val plan=ContactTransfer.plan(source)
    assertEquals(1,plan.skipped);assertEquals(1,plan.phones.size)
    val raw=Cards.encode(plan.data,null);val copy=Cards.parse(raw)
    assertNotEquals(source.uid,copy.uid);assertEquals("Fixture",copy.org)
    assertTrue(raw.contains("TEL;TYPE=CELL,PREF:5550101234"));assertTrue(raw.contains("EMAIL;TYPE=WORK:a@example.invalid"))
    assertTrue(copy.note.isEmpty());assertFalse(copy.favorite);assertFalse(raw.contains("item1.TEL"))
 }
 @Test fun combinePreservesTargetAndAvoidsDuplicates(){
    val source=card("source","TEL;TYPE=CELL,PREF:+1 (205) 555-0100\r\nEMAIL;TYPE=WORK:NEW@example.invalid\r\nNOTE:source")
    val target=card("target","TEL;TYPE=HOME:12055550100\r\nEMAIL;TYPE=HOME:old@example.invalid\r\nNOTE:target")
    val plan=ContactTransfer.plan(source,target)
    assertEquals(0,plan.phones.size);assertEquals(1,plan.emails.size)
    assertFalse(plan.emails[0].preferred)
    val raw=Cards.encode(plan.data,target)
    assertTrue(raw.contains("NOTE:target"));assertFalse(raw.contains("NOTE:source"))
    assertTrue(raw.contains("TEL;TYPE=HOME:12055550100"));assertTrue(raw.contains("EMAIL;TYPE=WORK:NEW@example.invalid"))
    assertEquals("target",Cards.parse(raw).uid)
 }
 @Test fun destinationRequiresFreshUniqueBook(){
    val books=listOf(Book("/a/","A"),Book("/b/","B"))
    assertEquals("/b/",ContactTransfer.verifyDestination("/b/",books))
    assertThrows(IllegalArgumentException::class.java){ContactTransfer.verifyDestination("/other/",books)}
    assertThrows(IllegalArgumentException::class.java){ContactTransfer.verifyDestination("",books)}
    assertThrows(IllegalArgumentException::class.java){ContactTransfer.verifyDestination("/b/",books+books[1])}
 }
 @Test fun staleAndIneligibleRejected(){
    val source=card("source","TEL:123")
    assertThrows(IllegalArgumentException::class.java){ContactTransfer.plan(source,source)}
    assertThrows(IllegalArgumentException::class.java){ContactTransfer.plan(source.copy(trashed=true))}
    assertThrows(IllegalArgumentException::class.java){ContactTransfer.verify(source,listOf(source.copy(etag="\"changed\"")))}
    assertEquals(source,ContactTransfer.verify(source,listOf(source)))
 }
}
