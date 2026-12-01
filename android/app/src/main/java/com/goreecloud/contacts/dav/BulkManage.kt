package com.goreecloud.contacts.dav

/** Bounded, non-destructive metadata changes. Preflight every selected revision before writing. */
object BulkManage {
    const val LIMIT=25
    val actions=listOf("favorite" to "Add to favorites","unfavorite" to "Remove from favorites","archive" to "Archive contacts")
    data class Change(val old:Card,val next:Card)
    data class Result(val changed:Int,val skipped:Int,val unconfirmed:Int,val notAttempted:Int){
        fun summary()="$changed confirmed changed, $skipped already set, $unconfirmed unconfirmed, $notAttempted not attempted."
    }
    fun plan(selected:List<Card>,fresh:List<Card>,action:String):List<Change>{
        require(action in actions.map{it.first} && selected.size in 1..LIMIT && selected.map{it.href}.distinct().size==selected.size){"Unsupported bulk selection."}
        return selected.map{saved->
            val old=ContactTransfer.verify(saved,fresh)
            Change(old,when(action){"favorite"->old.copy(favorite=true);"unfavorite"->old.copy(favorite=false);else->old.copy(archived=true)})
        }
    }
    fun execute(plan:List<Change>,write:(Change)->Unit):Result{
        val pending=plan.filter{it.old!=it.next}
        val skipped=plan.size-pending.size
        var done=0
        for(change in pending){
            try{write(change)}catch(e:kotlinx.coroutines.CancellationException){throw e}catch(_:Exception){return Result(done,skipped,1,pending.size-done-1)}
            done++
        }
        return Result(done,skipped,0,0)
    }
}
