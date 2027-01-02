package com.goreecloud.contacts.dav

import java.text.DateFormat
import java.util.Calendar
import java.util.Date

/** What syncing is doing. OFFLINE: no connection. SILENT: DAV does not answer. SIGN_IN: the password is needed again. TROUBLE: DAV said something odd. */
enum class Phase{IDLE,RUNNING,OFFLINE,SILENT,SIGN_IN,TROUBLE;
    /** Something holds the changes up. */
    val held get()=this!=IDLE&&this!=RUNNING
}
enum class Tone{FINE,NOTE,BAD}
data class Told(val icon:Icon,val title:String,val text:String="",val tone:Tone=Tone.NOTE){enum class Icon{OFFLINE,SYNC,KEY,WARNING,UP,CHECK}}

/** The words about syncing, in one place, so that the list, a person and the settings never say different things. The same as state.js of the web app. */
object SyncState {
    val WAITS=listOf(15,30,60,120,300)
    fun phaseOf(e:Throwable,online:Boolean)=when(e){is SignedOut->Phase.SIGN_IN;is NotAnswering->if(!online||e.lost)Phase.OFFLINE else Phase.SILENT;else->Phase.TROUBLE}
    fun people(n:Int)=if(n==1)"1 person" else "$n people"
    private fun changes(n:Int)=if(n==1)"1 change" else "$n changes"
    private fun wait(n:Int)=changes(n)+if(n==1)" waits" else " wait"
    fun clock(t:Long,now:Long=System.currentTimeMillis()):String {
        fun day(x:Long)=Calendar.getInstance().run{timeInMillis=x;get(Calendar.YEAR) to get(Calendar.DAY_OF_YEAR)}
        return (if(day(t)==day(now))DateFormat.getTimeInstance(DateFormat.SHORT) else DateFormat.getDateTimeInstance(DateFormat.MEDIUM,DateFormat.SHORT)).format(Date(t))
    }
    /** [waiting] can be sent. [open] are contacts that a person has to look at first, because they were changed twice or DAV did not take them. */
    fun told(phase:Phase,waiting:Int,open:Int=0,last:Long=0,auto:Boolean=true,problem:String=""):Told=when(phase){
        Phase.OFFLINE->Told(Told.Icon.OFFLINE,"Offline",if(waiting>0)changes(waiting)+" will be sent later." else "Everything here still works.")
        Phase.SILENT->Told(Told.Icon.SYNC,"DAV isn't answering",(if(waiting>0)wait(waiting)+" here. " else "")+"Contacts keeps trying.")
        Phase.SIGN_IN->Told(Told.Icon.KEY,"Sign in to sync again",if(waiting>0)wait(waiting)+" here." else "Changes stay on this phone until then.")
        Phase.TROUBLE->Told(Told.Icon.WARNING,"Syncing stopped",problem,Tone.BAD)
        Phase.RUNNING->Told(Told.Icon.SYNC,if(last>0)"Syncing…" else "Getting your contacts",if(last>0)"Last in step with DAV "+clock(last) else "",Tone.FINE)
        Phase.IDLE->when{
            waiting>0&&!auto->Told(Told.Icon.UP,wait(waiting)+" here","Contacts does not sync by itself. Choose Sync now.")
            waiting>0->Told(Told.Icon.UP,"Sending "+changes(waiting),tone=Tone.FINE)
            last>0->Told(Told.Icon.CHECK,if(open>0)"Everything else is the same in DAV" else "Everything is the same in DAV","Last checked "+clock(last),Tone.FINE)
            else->Told(Told.Icon.SYNC,"Not checked yet",tone=Tone.FINE)
        }
    }
    /** The same about one person, for the top of their page. */
    fun told(shown:Shown,phase:Phase):Told?=when{
        shown.refused!=null->Told(Told.Icon.WARNING,"DAV did not take this",shown.refused+" It is saved on this phone.",Tone.BAD)
        !shown.waits||!phase.held->null
        else->Told(Told.Icon.UP,"Saved on this phone",when(phase){Phase.OFFLINE->"Sent to DAV when you are back online.";Phase.SILENT->"Sent to DAV as soon as it answers.";Phase.SIGN_IN->"Sent to DAV when you have signed in again.";else->"Sent to DAV when syncing works again."})
    }
}
