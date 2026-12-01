package com.goreecloud.contacts.dav

/** Session-only directory read status. Never retains contact content or credentials. */
data class DirectoryRead(val book:String="", val phase:Phase=Phase.IDLE, val lastSuccess:Long?=null) {
    enum class Phase { IDLE, READING, READY, FAILED }
    fun start(target:String)=if(target.isEmpty()) DirectoryRead() else
        DirectoryRead(target, Phase.READING, lastSuccess.takeIf { book==target })
    fun success(now:Long)=if(phase==Phase.READING) copy(phase=Phase.READY,lastSuccess=now) else this
    fun fail()=if(phase==Phase.READING) copy(phase=Phase.FAILED) else this
    /** No repeated automatic failures or reads before a complete successful snapshot. */
    fun autoDue(now:Long):Boolean=phase==Phase.READY && lastSuccess?.let { now>=it && now-it>=AUTO_INTERVAL_MS }==true
    companion object { const val AUTO_INTERVAL_MS=60_000L }
    fun label():String {
        val stamp=lastSuccess?.let { java.text.DateFormat.getDateTimeInstance(java.text.DateFormat.SHORT,java.text.DateFormat.SHORT).format(java.util.Date(it)) }
        return when(phase){
            Phase.IDLE->"No address book selected"
            Phase.READING->"Reading address book…"
            Phase.READY->"Last successful read: "+stamp
            Phase.FAILED->"Read failed · "+(stamp?.let{"last successful read: "+it} ?: "no successful read this session")
        }
    }
}
