package com.goreecloud.contacts.dav
import org.junit.Assert.*
import org.junit.Test
class GroupMembershipTest {
 private fun contact(id:String)=Card(uid=id,name=id,href="/book/$id.vcf",etag="r")
 private fun group(member:String="X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:a")=Cards.parse("BEGIN:VCARD\r\nVERSION:3.0\r\nUID:g\r\nFN:Group\r\nX-ADDRESSBOOKSERVER-KIND:group\r\n$member\r\nEND:VCARD\r\n","/book/g.vcf","r")
 @Test fun additionsAndRemovalsPreserveOtherMembers(){
   val a=contact("a");val b=contact("b");val g=group()
   val fresh=listOf(a,b,g)
   assertEquals(listOf("a","b"),GroupMembership.plan(listOf(a,b),g,fresh,"group-add").next.members)
   assertEquals(emptyList<String>(),GroupMembership.plan(listOf(a),g,fresh,"group-remove").next.members)
   val noOp=GroupMembership.plan(listOf(a),g,fresh,"group-add")
   assertEquals(noOp.old,noOp.next)
   assertEquals(g.raw,noOp.next.raw)
 }
 @Test fun staleAmbiguousAndAdvancedMembershipRejected(){
   val a=contact("a");val g=group()
   assertThrows(IllegalArgumentException::class.java){GroupMembership.plan(listOf(a),g,listOf(a,g.copy(etag="new")),"group-add")}
   assertThrows(IllegalArgumentException::class.java){GroupMembership.plan(listOf(a),g,listOf(a.copy(etag="new"),g),"group-add")}
   assertThrows(IllegalArgumentException::class.java){GroupMembership.plan(listOf(a),g,listOf(a,a.copy(href="/book/duplicate.vcf"),g),"group-add")}
   assertFalse(GroupMembership.eligibleGroup(group("X-ADDRESSBOOKSERVER-MEMBER;TYPE=work:urn:uuid:a")))
   assertFalse(GroupMembership.eligibleGroup(group("X-ADDRESSBOOKSERVER-MEMBER:mailto:person@example.invalid")))
   assertFalse(GroupMembership.eligibleGroup(group("X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:a\r\nX-ADDRESSBOOKSERVER-MEMBER:urn:uuid:a")))
 }
}
