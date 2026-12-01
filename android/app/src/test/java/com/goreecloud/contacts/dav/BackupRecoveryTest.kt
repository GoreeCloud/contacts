package com.goreecloud.contacts.dav

import org.junit.Test
import org.junit.Assert.*

class BackupRecoveryTest {
    private val contact="BEGIN:VCARD\r\nVERSION:3.0\r\nUID:a\r\nFN:Fixture\r\nNOTE:private\r\nX-GOREECLOUD-TRASHED:TRUE\r\nEND:VCARD\r\n"
    private val group="BEGIN:VCARD\r\nVERSION:3.0\r\nUID:g\r\nFN:Family\r\nX-ADDRESSBOOKSERVER-KIND:group\r\nX-ADDRESSBOOKSERVER-MEMBER:urn:uuid:a\r\nEND:VCARD\r\n"
    private val unsupported="BEGIN:VCARD\r\nVERSION:2.1\r\nUID:u\r\nFN:Unsupported\r\nEND:VCARD\r\n"
    @Test fun authenticatedPreviewAndExclusions(){
        val pass="fixture-recovery-only".toCharArray()
        val envelope=OfflineEnvelope.seal((contact+group+unsupported).toByteArray(),pass)
        val data=BackupRecovery.unlock(envelope,pass)
        assertEquals(1,data.contacts.size);assertEquals(1,data.groups);assertEquals(1,data.unsupported)
        assertEquals(contact,data.contacts.single().raw)
        val existing=Cards.parse(contact,"/fixture/book/a.vcf")
        val plan=BulkImport.plan(data.contacts,listOf(existing));assertTrue(plan.ready.isEmpty());assertEquals(1,plan.skipped.size)
        assertFalse(BackupRecovery.withinLimits(plan.ready))
        assertTrue(BackupRecovery.withinLimits(data.contacts))
        assertThrows(IllegalArgumentException::class.java){BackupRecovery.unlock(envelope,"wrong-passphrase".toCharArray())}
        envelope[envelope.lastIndex]=(envelope.last().toInt() xor 1).toByte()
        assertThrows(IllegalArgumentException::class.java){BackupRecovery.unlock(envelope,pass)}
    }
    @Test fun invalidOrOversizedBackupsCannotProceed(){
        for(raw in listOf(contact+contact,contact+group.replace("UID:g","UID:a"),contact+"BEGIN:VCARD\r\n",contact+"garbage")){
            assertThrows(IllegalArgumentException::class.java){BackupRecovery.parse(raw.toByteArray())}
        }
        assertThrows(IllegalArgumentException::class.java){BackupRecovery.parse(byteArrayOf(0xC3.toByte(),0x28))}
        assertFalse(BackupRecovery.withinLimits(List(51){Cards.parse(contact.replace("UID:a","UID:"+it))}))
        assertThrows(IllegalArgumentException::class.java){BackupRecovery.parse((0..500).joinToString(""){contact.replace("UID:a","UID:"+it)}.toByteArray())}
    }
}
