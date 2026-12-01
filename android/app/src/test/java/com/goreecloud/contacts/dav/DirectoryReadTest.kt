package com.goreecloud.contacts.dav
import org.junit.Assert.*
import org.junit.Test

class DirectoryReadTest {
    @Test fun automaticReadRequiresFreshReadyStateAndInterval(){
        val ready=DirectoryRead().start("/a/").success(1000L)
        assertFalse(ready.autoDue(60_999L))
        assertTrue(ready.autoDue(61_000L))
        assertFalse(ready.autoDue(999L))
        assertFalse(ready.start("/a/").autoDue(120_000L))
        assertFalse(ready.start("/a/").fail().autoDue(120_000L))
        assertFalse(DirectoryRead().autoDue(120_000L))
    }
    @Test fun statusTransitionsAndBookIsolation(){
        val initial=DirectoryRead()
        assertEquals(DirectoryRead.Phase.IDLE,initial.phase)
        val first=initial.start("/a/")
        assertEquals(DirectoryRead.Phase.READING,first.phase)
        assertNull(first.lastSuccess)
        val read=first.success(123L)
        assertEquals(DirectoryRead.Phase.READY,read.phase)
        assertEquals(123L,read.lastSuccess)
        val failed=read.start("/a/").fail()
        assertEquals(DirectoryRead.Phase.FAILED,failed.phase)
        assertEquals(123L,failed.lastSuccess)
        assertTrue(failed.label().startsWith("Read failed"))
        assertNull(failed.start("/b/").lastSuccess)
        assertEquals(initial,failed.start(""))
        assertEquals(456L,failed.start("/a/").success(456L).lastSuccess)
        assertEquals(initial,initial.success(1L))
    }
}
