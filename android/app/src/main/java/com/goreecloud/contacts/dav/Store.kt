package com.goreecloud.contacts.dav

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.UUID

/**
 * The contacts of this phone and their syncing, for as long as the app runs. The screens only look at it, so turning the phone
 * loses nothing. The password lives in [dav] alone and is never written down.
 */
class Store private constructor(private val app:Context) {
    private val scope=CoroutineScope(SupervisorJob()+Dispatchers.Main.immediate)
    private var disk:Ledger?=null
    /** How DAV is reached. Another one is only put in to look at the screens with invented people. */
    internal var connect:(String,String,String)->Remote=::Dav
    private var dav:Remote?=null
    private var job:Job?=null;private var retry:Job?=null;private var soon:Job?=null
    private var more=false;private var failed=0;private var checked=0L

    /** The storage is being opened. That is the only moment without an answer to who is here. */
    var opening by mutableStateOf(true);private set
    /** The storage is there and can't be opened, for example after the phone lost its keys. */
    var broken by mutableStateOf(false);private set
    var ledger by mutableStateOf<Ledger?>(null);private set
    var meta by mutableStateOf(Meta());private set
    var people by mutableStateOf(emptyList<Shown>());private set
    var phase by mutableStateOf(Phase.IDLE);private set
    var problem by mutableStateOf("");private set
    /** How many contacts have arrived, and of how many, during the first read. */
    var arrived by mutableStateOf<Pair<Int,Int>?>(null);private set
    var online by mutableStateOf(true);private set
    var signedIn by mutableStateOf(false);private set
    /** Somebody wants to sign in and there is no connection. It goes on by itself. */
    var again by mutableStateOf<Again?>(null);private set
    class Again internal constructor(internal val dav:Remote,internal val user:String,internal val keep:Boolean)

    val account get()=meta.account
    val synced get()=account?.synced==true
    /** What can be sent. What a person has to look at first is not counted. */
    val waiting get()=sendable
    private var sendable by mutableStateOf(0)
    val open get()=people.count{it.clash||it.refused!=null}
    val told get()=SyncState.told(phase,waiting,open,meta.last,meta.auto,problem)
    /** The very first read is still on its way, and nobody is here yet. */
    val loading get()=synced&&meta.last==0L&&people.isEmpty()&&phase==Phase.RUNNING

    init{
        app.getSystemService(ConnectivityManager::class.java)?.let{m->
            online=m.getNetworkCapabilities(m.activeNetwork)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)==true
            m.registerDefaultNetworkCallback(object:ConnectivityManager.NetworkCallback(){
                override fun onAvailable(network:Network){scope.launch{online=true;failed=0;sync();retryAgain()}}
                override fun onLost(network:Network){scope.launch{online=false;if(synced&&signedIn&&job?.isActive!=true)phase=Phase.OFFLINE}}
            })
        }
        scope.launch{
            try{
                val l=withContext(Dispatchers.IO){Ledger(DeviceVault.open(app))};disk=l
                if(l.meta.account!=null)use(l)
            }catch(e:CancellationException){throw e}catch(_:Exception){broken=true}
            opening=false
        }
    }
    private fun use(l:Ledger){ledger?.onChange=null;ledger=l;l.onChange={show(l)};show(l);phase=if(l.meta.account?.synced==true&&dav==null)Phase.SIGN_IN else Phase.IDLE}
    private val showing=Any()
    private fun show(l:Ledger)=synchronized(showing){
        if(ledger!==l)return@synchronized
        meta=l.meta;people=l.shown();sendable=l.waiting().count{it.clash==null&&it.refused==null}
        if(sendable>0&&l.meta.account?.synced==true)scope.launch{if(failed==0&&job?.isActive!=true){soon?.cancel();soon=launch{delay(250);sync()}}}
    }

    /** Syncing runs beside everything else and never blocks it. After a fault it is tried again, each time after a longer wait. */
    fun sync(byHand:Boolean=false){
        val l=ledger?:return
        if(l.meta.account?.synced!=true||!byHand&&!l.meta.auto&&failed==0)return
        val to=dav;if(to==null){phase=Phase.SIGN_IN;return}
        if(job?.isActive==true){more=true;return}
        if(!online){phase=Phase.OFFLINE;return}
        retry?.cancel();more=false;phase=Phase.RUNNING
        job=scope.launch{
            try{
                withContext(Dispatchers.IO){Sync.run(l,to){a,b->arrived=a to b}}
                failed=0;problem="";phase=Phase.IDLE
            }catch(e:CancellationException){throw e}catch(_:LeftHere){}catch(e:Exception){
                if(ledger!==l)return@launch
                if(restarting){restarting=false;more=true;failed=0;return@launch}
                phase=SyncState.phaseOf(e,online);problem=if(phase==Phase.TROUBLE)e.message.orEmpty() else ""
                if(phase==Phase.SIGN_IN){dav=null;signedIn=false} else{val wait=SyncState.WAITS[minOf(failed++,SyncState.WAITS.size-1)];retry=scope.launch{delay(wait*1000L);sync()}}
            }finally{arrived=null;checked=System.currentTimeMillis();if(more&&failed==0&&ledger===l)scope.launch{delay(50);sync(true)}}
        }
    }
    private var restarting=false
    /** Gives up what is under way and begins again. */
    fun restart(){restarting=true;val to=dav;scope.launch(Dispatchers.IO){to?.stop()}}
    /** When somebody comes back to the app, and every minute while it is open. */
    fun look(){if(failed==0&&System.currentTimeMillis()-checked>5000)sync()}

    /** Signs in. Who is on this phone already goes along. Without a connection the card file closes, and [again] goes on by itself. */
    suspend fun signIn(server:String,user:String,password:String,keep:Boolean){
        val to=connect(server,user,password)
        try{withContext(Dispatchers.IO){to.books()}}catch(e:NotAnswering){if(account==null&&(e.lost||!online)){again=Again(to,user,keep);retryAgain();return};throw e}
        enter(to,user,keep)
    }
    private suspend fun enter(to:Remote,user:String,keep:Boolean){
        val was=account;dav=to;signedIn=true;again=null;failed=0;problem=""
        if(was?.synced==true){sync(true);return}
        val l=if(was!=null)requireNotNull(ledger) else disk?.takeIf{keep}?:Ledger(MemoryVault())
        withContext(Dispatchers.IO){l.note{it.copy(account=Account(was?.id?:UUID.randomUUID().toString(),to.serverOrigin,user),last=0)}}
        use(l);sync(true)
    }
    private var trying:Job?=null
    var back by mutableStateOf(false);private set
    private fun retryAgain(){
        val a=again?:return;if(trying?.isActive==true)return
        trying=scope.launch{
            while(again===a){
                if(online)try{
                    withContext(Dispatchers.IO){a.dav.books()};if(again!==a)return@launch
                    back=true;delay(1600);back=false;if(again===a)enter(a.dav,a.user,a.keep);return@launch
                }catch(e:CancellationException){throw e}catch(e:Exception){if(SyncState.phaseOf(e,online)!=Phase.OFFLINE){again=null;said=e.message.orEmpty();return@launch}}
                delay(5000)
            }
        }
    }
    /** Why signing in did not go on. */
    var said by mutableStateOf("")
    fun stopWaiting(){again=null;back=false}

    /** Without an account. Nothing leaves the phone. */
    suspend fun startHere(){
        val l=requireNotNull(disk);again=null
        withContext(Dispatchers.IO){l.note{Meta(Account(UUID.randomUUID().toString()),listOf(Book(Ledger.HERE,"On this phone")))}};use(l)
    }
    val canKeep get()=disk!=null
    /** Signs out and takes everything off this phone. What is in DAV stays there. */
    suspend fun leave(){
        val l=ledger?:return
        withContext(Dispatchers.IO){l.wipe()}
        job?.cancel();retry?.cancel();soon?.cancel();l.onChange=null;ledger=null;dav=null;signedIn=false;failed=0;meta=Meta();people=emptyList();sendable=0;phase=Phase.IDLE;problem="";arrived=null
    }
    /** Starts again with an empty storage, after a person agreed. */
    suspend fun startOver(){
        withContext(Dispatchers.IO){DeviceVault.destroy(app);disk=Ledger(DeviceVault.open(app))};broken=false
    }
    companion object{
        @Volatile private var one:Store?=null
        fun get(context:Context)=one?:synchronized(this){one?:Store(context.applicationContext).also{one=it}}
    }
}
