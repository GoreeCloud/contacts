package com.goreecloud.contacts.dav
import org.junit.Assert.*
import org.junit.Test
class TrashTest{
 @Test fun moveRestorePreservesDataAndArchive(){
   val raw="BEGIN:VCARD\r\nVERSION:3.0\r\nUID:fixture\r\nFN:Fixture\r\nN:Fixture;;;;\r\nTEL;TYPE=HOME:1234567890\r\nNOTE:private fixture\r\nX-GOREECLOUD-ARCHIVED:TRUE\r\nX-GOREECLOUD-FAVORITE:TRUE\r\nEND:VCARD\r\n"
   val old=Cards.parse(raw,"/fixture.vcf","etag")
   val moved=Cards.parse(Cards.encode(old.copy(trashed=true),old),old.href,"new")
   assertTrue(moved.trashed&&moved.archived&&moved.favorite)
   assertEquals(old.uid,moved.uid);assertEquals(old.note,moved.note)
   assertTrue(Cards.lines(moved.raw).contains("TEL;TYPE=HOME:1234567890"))
   assertEquals(listOf(moved),Directory.select(listOf(moved),scope="trash"))
   for(scope in listOf("all","archive","favorites","g:/group.vcf"))assertTrue(Directory.select(listOf(moved),scope=scope).isEmpty())
   val restored=Cards.parse(Cards.encode(moved.copy(trashed=false),moved),old.href,"restored")
   assertFalse(restored.trashed);assertTrue(restored.archived&&restored.favorite)
   assertEquals(listOf(restored),Directory.select(listOf(restored),scope="archive"))
 }
 @Test fun hiddenFromDuplicatesAndGroupDirectory(){
   val c=Card(uid="a",href="/a.vcf",name="A",phone=listOf("1234567890"),trashed=true)
   val other=c.copy(uid="b",href="/b.vcf",trashed=false)
   val group=Card(group=true,href="/g.vcf",members=listOf("a","b"))
   assertTrue(Directory.duplicates(listOf(c,other)).isEmpty())
   assertEquals(listOf(other),Directory.select(listOf(c,other,group),scope="g:/g.vcf"))
 }
}
