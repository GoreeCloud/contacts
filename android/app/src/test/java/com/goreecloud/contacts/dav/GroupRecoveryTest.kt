package com.goreecloud.contacts.dav

import org.junit.Test
import org.junit.Assert.*

class GroupRecoveryTest {
    private val raw="BEGIN:VCARD\r\nVERSION:3.0\r\nUID:g\r\nFN:Fixture group\r\nN:Group;;;;\r\nX-ADDRESSBOOKSERVER-KIND:group\r\nX-ADDRESSBOOKSERVER-MEMBER:urn:uuid:a\r\nEND:VCARD\r\n"
    private val member=Cards.parse("BEGIN:VCARD\r\nVERSION:3.0\r\nUID:a\r\nFN:Fixture member\r\nEND:VCARD\r\n","/fixture/book/a.vcf","\"1\"")
    @Test fun supportedGroupFormatsAndBackupPreview(){
        val legacy=GroupRecovery.parse(raw)
        val standard=GroupRecovery.parse(raw.replace("VERSION:3.0","VERSION:4.0").replace("X-ADDRESSBOOKSERVER-KIND","KIND").replace("X-ADDRESSBOOKSERVER-MEMBER","MEMBER"))
        assertEquals(listOf("a"),legacy.members);assertEquals(legacy.members,standard.members)
        assertEquals("g",standard.uid)
        val data=BackupRecovery.parse((member.raw+raw).toByteArray())
        assertEquals(1,data.groupCards.size);assertEquals(1,data.groups)
        val plan=GroupRecovery.preview(data.groupCards,listOf(member)).single()
        assertTrue(plan.ready);assertEquals(listOf(member),plan.members)
        assertEquals(raw,GroupRecovery.verify(plan,listOf(member)).raw)
        assertTrue(GroupRecovery.confirmed(legacy,listOf(member,legacy.copy(href="/fixture/book/g.vcf",etag="\"2\""))))
        assertFalse(GroupRecovery.confirmed(legacy,listOf(legacy.copy(members=emptyList()))))
    }
    @Test fun blocksUnsafeMemberAndStaleOrExistingGroup(){
        val g=GroupRecovery.parse(raw)
        val plan=GroupRecovery.preview(listOf(g),listOf(member)).single()
        for(fresh in listOf(emptyList(),listOf(member.copy(archived=true)),listOf(member.copy(trashed=true)),listOf(member.copy(etag="W/\"1\"")),listOf(member,member.copy(href="/fixture/book/b.vcf")),listOf(member,g),listOf(member.copy(raw=member.raw.replace("UID:a","UID:b"))),listOf(member.copy(raw=member.raw.replace("END:VCARD","KIND:Group\r\nEND:VCARD"))))){
            assertFalse(GroupRecovery.preview(listOf(g),fresh).single().ready)
            assertThrows(IllegalArgumentException::class.java){GroupRecovery.verify(plan,fresh)}
        }
        assertThrows(IllegalArgumentException::class.java){GroupRecovery.verify(plan,listOf(member.copy(etag="\"2\"")))}
        assertThrows(IllegalArgumentException::class.java){GroupRecovery.verify(plan,listOf(member.copy(raw=member.raw.replace("Fixture member","Changed"))))}
    }
    @Test fun rejectsNonordinaryGroupsWithoutWeakeningContactImport(){
        for(bad in listOf(raw.replace("urn:uuid:a","mailto:fixture@example.invalid"),raw.replace("urn:uuid:a","urn:uuid:g"),raw.replace("X-ADDRESSBOOKSERVER-MEMBER:","X-ADDRESSBOOKSERVER-MEMBER;TYPE=HOME:"),raw.replace("END:VCARD","X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:a\r\nEND:VCARD"),raw.replace("END:VCARD","UID:another\r\nEND:VCARD"),raw.replace("END:VCARD","PHOTO:https://fixture.invalid/p.jpg\r\nEND:VCARD"))){
            assertThrows(IllegalArgumentException::class.java){GroupRecovery.parse(bad)}
        }
        assertThrows(IllegalArgumentException::class.java){CardImport.parse(raw.toByteArray())}
        val excluded=BackupRecovery.parse(raw.replace("urn:uuid:a","mailto:fixture@example.invalid").toByteArray())
        assertEquals(1,excluded.groups);assertTrue(excluded.groupCards.isEmpty())
    }
}
