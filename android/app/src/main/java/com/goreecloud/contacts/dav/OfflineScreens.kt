package com.goreecloud.contacts.dav

import android.provider.Settings
import androidx.compose.animation.core.*
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

/** The colors of the address book: its six tabs and what lies on them, in light and dark. The same as on the web. */
internal class BookColors(val tabs:List<Color>,val ring:Color,val alert:Color,val alertInk:Color,val outline:Color)
private val lightBook=BookColors(listOf(0xFFB9E6EA,0xFFFFD5C7,0xFFE6D8F7,0xFFFBE3AE,0xFFD3EBCF,0xFFF9D3DF).map{Color(it)},Color(0x42FFFFFF),Color(0xFFFFF1D6),Color(0xFF955000),Color(0xFFE1E4E4))
private val darkBook=BookColors(listOf(0xFF1C4F58,0xFF6B3324,0xFF4A3570,0xFF5C4412,0xFF2C5230,0xFF672F45).map{Color(it)},Color(0x0FFFFFFF),Color(0xFF3D2D10),Color(0xFFFFCE83),Color(0xFF2C2F2F))
private val dark @Composable get()=MaterialTheme.colorScheme.background.luminance()<0.5f
internal val bookColors @Composable get()=if(dark)darkBook else lightBook
private val cover=Color(0xFF00697A)
/** People who turned movement off in Android get a still picture. */
@Composable private fun moves():Boolean{val c=LocalContext.current;return remember{Settings.Global.getFloat(c.contentResolver,Settings.Global.ANIMATOR_DURATION_SCALE,1f)>0f}}

private fun icon(i:Told.Icon)=when(i){Told.Icon.OFFLINE->R.drawable.kl_cloud_off;Told.Icon.SYNC->R.drawable.gc_sync;Told.Icon.KEY->R.drawable.kl_key;Told.Icon.WARNING->R.drawable.kl_alert;Told.Icon.UP->R.drawable.kl_arrow_up;Told.Icon.CHECK->R.drawable.gc_check}
/** One short line of state with a symbol, and sometimes one thing to do about it. */
@Composable internal fun Strip(icon:Int,title:String,text:String,modifier:Modifier=Modifier,bad:Boolean=false,action:(@Composable ()->Unit)?=null){
    val colors=MaterialTheme.colorScheme
    Surface(modifier.fillMaxWidth(),shape=RoundedCornerShape(22.dp),color=if(bad)bookColors.alert else colors.primaryContainer,contentColor=if(bad)colors.onSurface else colors.onPrimaryContainer){
        Row(Modifier.padding(start=16.dp,end=8.dp,top=8.dp,bottom=8.dp).heightIn(min=44.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)){
            Icon(painterResource(icon),null,Modifier.size(22.dp),tint=if(bad)bookColors.alertInk else LocalContentColor.current)
            Column(Modifier.weight(1f).semantics(mergeDescendants=true){liveRegion=LiveRegionMode.Polite}){
                Text(title,style=MaterialTheme.typography.bodyMedium,fontWeight=FontWeight.SemiBold)
                if(text.isNotEmpty())Text(text,style=MaterialTheme.typography.bodyMedium)
            }
            action?.invoke()
        }
    }
}
@Composable internal fun Strip(told:Told,modifier:Modifier=Modifier,action:(@Composable ()->Unit)?=null)=Strip(icon(told.icon),told.title,told.text,modifier,told.tone==Tone.BAD,action)
@Composable internal fun StripButton(text:String,enabled:Boolean=true,onClick:()->Unit){
    Button(onClick,enabled=enabled,colors=ButtonDefaults.buttonColors(containerColor=MaterialTheme.colorScheme.background,contentColor=MaterialTheme.colorScheme.onBackground),contentPadding=PaddingValues(horizontal=16.dp)){Text(text)}
}
@Composable private fun BigButton(text:String,icon:Int?=null,tonal:Boolean=false,enabled:Boolean=true,onClick:()->Unit){
    val content:@Composable RowScope.()->Unit={if(icon!=null){Icon(painterResource(icon),null,Modifier.size(22.dp));Spacer(Modifier.width(10.dp))};Text(text,style=MaterialTheme.typography.titleMedium)}
    if(tonal)FilledTonalButton(onClick,Modifier.fillMaxWidth().heightIn(min=54.dp),enabled=enabled,colors=ButtonDefaults.filledTonalButtonColors(containerColor=MaterialTheme.colorScheme.primaryContainer,contentColor=MaterialTheme.colorScheme.onPrimaryContainer),content=content)
    else Button(onClick,Modifier.fillMaxWidth().heightIn(min=54.dp),enabled=enabled,content=content)
}
@Composable private fun Headline(text:String)=Text(text,Modifier.semantics{heading()},style=MaterialTheme.typography.headlineSmall)
@Composable private fun Soft(text:String,modifier:Modifier=Modifier)=Text(text,modifier,style=MaterialTheme.typography.bodyLarge,color=MaterialTheme.colorScheme.onSurfaceVariant)
@Composable internal fun LabeledSwitch(title:String,help:String,checked:Boolean,enabled:Boolean,onChange:(Boolean)->Unit){
    Row(Modifier.fillMaxWidth().toggleable(value=checked,enabled=enabled,role=Role.Switch,onValueChange=onChange).padding(vertical=8.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(16.dp)){
        Column(Modifier.weight(1f)){Text(title,style=MaterialTheme.typography.titleSmall);if(help.isNotEmpty())Text(help,style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)}
        Switch(checked,null,enabled=enabled)
    }
}

/** The cover of the address book with its tabs. Both ways in lead to the same app. */
@Composable internal fun StartScreen(busy:Boolean,message:String,form:Boolean,canKeep:Boolean,keep:Boolean,onKeep:(Boolean)->Unit,onForm:(Boolean)->Unit,onSignIn:(String,String,String)->Unit,onHere:()->Unit){
    val tabs=bookColors.tabs
    Row(Modifier.fillMaxSize().background(cover).safeDrawingPadding().imePadding().padding(vertical=20.dp)){
        Surface(Modifier.weight(1f).fillMaxHeight(),shape=RoundedCornerShape(topEnd=40.dp,bottomEnd=40.dp),color=MaterialTheme.colorScheme.background){
            Column(Modifier.verticalScroll(rememberScrollState()).padding(start=26.dp,end=24.dp,top=32.dp,bottom=28.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
                Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(16.dp)){
                    Image(painterResource(R.drawable.contacts_icon),null,Modifier.size(60.dp))
                    Column{Text("Contacts",Modifier.semantics{heading()},style=MaterialTheme.typography.headlineLarge);Text("Your address book, also without a connection.",style=MaterialTheme.typography.bodyMedium,color=MaterialTheme.colorScheme.onSurfaceVariant)}
                }
                Spacer(Modifier.height(8.dp))
                if(message.isNotEmpty())Strip(R.drawable.kl_alert,message,"",bad=true)
                if(busy)LinearProgressIndicator(Modifier.fillMaxWidth())
                if(form){
                    Headline("Sign in to GoreeCloud DAV")
                    SignInForm(null,"",busy,onSignIn){if(canKeep)LabeledSwitch("Keep my contacts on this phone","They then open without a connection. Turn this off on a phone that is not yours.",keep,!busy,onKeep)}
                    Text("Use a device password that you made for this app in GoreeCloud DAV, not the one of your account. It is never kept, and goes only to the DAV you name here.",style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
                    TextButton(enabled=!busy,onClick={onForm(false)}){GcGlyph(R.drawable.gc_arrow_left,null,Modifier.size(20.dp));Spacer(Modifier.width(8.dp));Text("Back")}
                }else{
                    Headline("Keep them on all your devices");Soft("Sign in, and your contacts sync with GoreeCloud DAV.")
                    BigButton("Sign in",R.drawable.kl_key,enabled=!busy){onForm(true)}
                    HorizontalDivider(Modifier.padding(vertical=14.dp),color=MaterialTheme.colorScheme.outlineVariant)
                    Headline("Or start right here");Soft("No account. They stay on this phone only. You can sign in later.")
                    BigButton("Use without an account",tonal=true,enabled=!busy&&canKeep,onClick=onHere)
                }
            }
        }
        Column(Modifier.width(50.dp).fillMaxHeight().padding(end=8.dp,top=48.dp,bottom=48.dp).clearAndSetSemantics{},verticalArrangement=Arrangement.spacedBy(10.dp)){
            "ABCDEFGH".forEachIndexed{i,l->Box(Modifier.weight(1f).fillMaxWidth().clip(RoundedCornerShape(topEnd=14.dp,bottomEnd=14.dp)).background(tabs[i%6]),contentAlignment=Alignment.Center){Text(l.toString(),style=MaterialTheme.typography.titleMedium,color=MaterialTheme.colorScheme.onBackground)}}
        }
    }
}
/** The password goes from the boxes to its own server and is forgotten by the screen. [known] is there after the first time, and then only the password is asked for. */
@Composable internal fun SignInForm(known:String?,name:String,busy:Boolean,onSignIn:(String,String,String)->Unit,more:@Composable ()->Unit={}){
    var server by remember{mutableStateOf(known.orEmpty())};var user by remember{mutableStateOf(name)};var password by remember{mutableStateOf("")}
    Column(verticalArrangement=Arrangement.spacedBy(12.dp)){
        if(known==null){
            OutlinedTextField(server,{server=it.take(300)},Modifier.fillMaxWidth(),enabled=!busy,label={Text("DAV address")},placeholder={Text("dav.example")},singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Uri,imeAction=ImeAction.Next,autoCorrectEnabled=false))
            OutlinedTextField(user,{user=it.take(80)},Modifier.fillMaxWidth(),enabled=!busy,label={Text("Username")},singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Ascii,imeAction=ImeAction.Next,autoCorrectEnabled=false))
        }
        OutlinedTextField(password,{password=it.take(1000)},Modifier.fillMaxWidth(),enabled=!busy,label={Text("Device password")},singleLine=true,visualTransformation=PasswordVisualTransformation(),keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password,imeAction=ImeAction.Done))
        more()
        BigButton("Sign in",enabled=!busy&&server.isNotBlank()&&user.isNotBlank()&&password.isNotEmpty()){val p=password;password="";onSignIn(if("://" in server)server.trim() else "https://"+server.trim(),user.trim(),p)}
    }
}

/** The card file of the app icon. Closed while there is nobody to show; the cover lifts when the connection is back. */
@Composable private fun CardFile(back:Boolean,size:Dp){
    val moves=moves();val night=dark;val unit=size/128
    val time=if(moves&&!back)rememberInfiniteTransition(label="file").animateFloat(0f,1f,infiniteRepeatable(tween(5000,easing=LinearEasing)),"peek") else remember{mutableFloatStateOf(0f)}
    val lift by animateFloatAsState(if(back)1f else 0f,if(moves)tween(1100,150,CubicBezierEasing(.5f,0f,.3f,1f)) else snap(),label="lift")
    fun swing(vararg at:Pair<Float,Float>):Float{val t=time.value;for(i in 1 until at.size)if(t<=at[i].first){val (a,x)=at[i-1];val (b,y)=at[i];return x+(y-x)*((t-a)/(b-a)).coerceIn(0f,1f)};return at.last().second}
    Box(Modifier.size(size).clearAndSetSemantics{}){
        Image(painterResource(R.drawable.file_cards),null,Modifier.matchParentSize().graphicsLayer{translationY=(unit*11*(1f-lift)).toPx()})
        Image(painterResource(if(night)R.drawable.file_stand_dark else R.drawable.file_stand),null,Modifier.matchParentSize())
        if(back)Image(painterResource(R.drawable.file_front),null,Modifier.matchParentSize())
        Image(painterResource(if(night)R.drawable.file_lid_dark else R.drawable.file_lid),null,Modifier.matchParentSize().graphicsLayer{
            translationY=(unit*(swing(0f to 0f,.55f to 0f,.61f to -9f,.66f to -1f,.71f to -6f,.8f to 0f,1f to 0f)-78f*lift)).toPx();rotationZ=-7f*lift;alpha=1f-lift;transformOrigin=TransformOrigin(.5f,.14f)
        })
        for(x in listOf(4f,96f))Image(painterResource(R.drawable.file_knob),null,Modifier.offset(unit*x,unit*74).size(unit*28).graphicsLayer{rotationZ=swing(0f to 0f,.55f to 0f,.6f to 38f,.65f to 0f,.7f to 26f,.78f to 0f,1f to 0f)+360f*lift})
    }
}
@Composable internal fun ClosedFileScreen(back:Boolean,canKeep:Boolean,onHere:()->Unit,onCancel:()->Unit){
    val sea=bookColors.tabs[0];val ring=bookColors.ring
    val stage:@Composable (Modifier,Dp)->Unit={m,size->
        Box(m.background(sea).clipToBounds().drawBehind{drawCircle(ring,215.dp.toPx(),Offset(this.size.width-85.dp.toPx(),175.dp.toPx()));drawCircle(ring,145.dp.toPx(),Offset(this.size.width-85.dp.toPx(),175.dp.toPx()))},contentAlignment=Alignment.Center){CardFile(back,size)}
    }
    val words:@Composable (Modifier)->Unit={m->
        Column(m.verticalScroll(rememberScrollState()).padding(26.dp),horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.spacedBy(10.dp,Alignment.CenterVertically)){
            Column(Modifier.semantics(mergeDescendants=true){liveRegion=LiveRegionMode.Polite},horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.spacedBy(10.dp)){
                Text(if(back)"You're back online" else "No connection",style=MaterialTheme.typography.headlineMedium,textAlign=TextAlign.Center)
                for(t in if(back)listOf("Going on with signing in…") else listOf("Signing in needs one. Nobody is on this phone yet, so there is nobody to show.","It goes on by itself as soon as it can."))Text(t,style=MaterialTheme.typography.bodyLarge,color=MaterialTheme.colorScheme.onSurfaceVariant,textAlign=TextAlign.Center)
            }
            if(!back){Spacer(Modifier.height(6.dp));if(canKeep)BigButton("Use without an account",onClick=onHere);TextButton(onCancel,Modifier.heightIn(min=48.dp)){Text("Back")}}
        }
    }
    BoxWithConstraints(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)){
        val wide=maxWidth;val high=maxHeight
        if(wide>high)Row{stage(Modifier.fillMaxHeight().weight(.46f).clip(RoundedCornerShape(topEnd=44.dp,bottomEnd=44.dp)),minOf(wide*.3f,high*.7f));words(Modifier.weight(.54f).fillMaxHeight().safeDrawingPadding())}
        else Column{stage(Modifier.fillMaxWidth().height(high*.48f).clip(RoundedCornerShape(bottomStart=44.dp,bottomEnd=44.dp)),minOf(wide*.7f,high*.34f));words(Modifier.weight(1f).fillMaxWidth().navigationBarsPadding())}
    }
}
/** The storage is there and can't be read. Nothing is thrown away without an answer. */
@Composable internal fun BrokenScreen(busy:Boolean,onStartOver:()->Unit){
    var sure by remember{mutableStateOf(false)}
    Column(Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(26.dp),verticalArrangement=Arrangement.spacedBy(14.dp,Alignment.CenterVertically)){
        Headline("Contacts can't open what it keeps on this phone");Soft("The key for it is gone or damaged. Close Contacts and try once more. If that does not help, start again: contacts that were synced come back from GoreeCloud DAV.")
        BigButton(if(sure)"Yes, remove it and start again" else "Start again",tonal=!sure,enabled=!busy){if(sure)onStartOver() else sure=true}
        if(sure)Soft("Changes that were not sent, and contacts without an account, are lost.")
    }
}

private val leafing=listOf(.58f to .38f,.44f to .40f,.66f to .36f,.50f to .39f,.61f to .37f,.47f to .40f,.55f to .38f,.63f to .35f)
/** The first read from DAV. Outlines tip over one by one, like cards on the wheel. Only this once; later the list is on the phone. */
@Composable internal fun Leafing(modifier:Modifier,arrived:Int,onAgain:()->Unit){
    val moves=moves();val colors=bookColors;val out=colors.outline
    var late by remember(arrived){mutableStateOf(false)};LaunchedEffect(arrived){delay(12_000);late=true}
    val time=if(moves)rememberInfiniteTransition(label="leaf").animateFloat(0f,3600f,infiniteRepeatable(tween(3600,easing=LinearEasing)),"leaf") else remember{mutableFloatStateOf(3000f)}
    Column(modifier.verticalScroll(rememberScrollState(),enabled=false)){
        if(late)Strip(R.drawable.kl_clock,"This is taking longer than usual","Contacts keeps trying.",Modifier.padding(bottom=8.dp),bad=true){StripButton("Start again",onClick=onAgain)}
        Column(Modifier.clearAndSetSemantics{}){leafing.forEachIndexed{i,(a,b)->
            fun part()=((time.value-i*420f+3600f)%3600f)/3600f
            if(i in listOf(0,1,3,5))Box(Modifier.padding(start=8.dp,top=14.dp,bottom=6.dp).size(13.dp,10.dp).clip(CircleShape).background(out))
            fun tint():Color{val p=part();val c=colors.tabs[i%6];return when{p<.06f->out;p<.16f->c;p<.3f->lerp(c,out,(p-.16f)/.14f);else->out}}
            Row(Modifier.fillMaxWidth().height(64.dp).padding(horizontal=12.dp).graphicsLayer{
                val p=part();transformOrigin=TransformOrigin(.5f,1f);cameraDistance=14f*density
                rotationX=when{p<.06f->-88f*(p/.06f)*(p/.06f);p<.15f->80f*(1f-FastOutSlowInEasing.transform((p-.06f)/.09f));else->0f};alpha=if(p in .03f.. .08f).6f else 1f
            },verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)){
                Box(Modifier.size(44.dp).clip(CircleShape).drawBehind{drawRect(tint())})
                Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(9.dp)){
                    Box(Modifier.fillMaxWidth(a).height(13.dp).clip(CircleShape).drawBehind{drawRect(tint())});Box(Modifier.fillMaxWidth(b).height(10.dp).clip(CircleShape).drawBehind{drawRect(tint())})
                }
            }
        }}
    }
}

/** The same detail was changed on two devices. Until this is answered, both versions are kept. */
@Composable internal fun WhichOneScreen(card:Card,choice:Merged,at:Long,busy:Boolean,onKeep:(Map<String,Take>)->Unit,onBoth:()->Unit,onBack:()->Unit){
    var take by remember(card.href,choice){mutableStateOf(emptyMap<String,Take>())};val one=choice.open.size==1
    Column(Modifier.fillMaxSize(),verticalArrangement=Arrangement.spacedBy(8.dp)){
        Surface(Modifier.fillMaxWidth(),shape=RoundedCornerShape(30.dp),color=bookColors.tabs[2]){
            Row(Modifier.padding(start=4.dp,end=14.dp,top=12.dp,bottom=12.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(8.dp)){
                IconButton(onBack,enabled=!busy){GcGlyph(R.drawable.gc_arrow_left,"Back")}
                Text(card.name,Modifier.weight(1f).semantics{heading()},style=MaterialTheme.typography.headlineSmall);DirectoryAvatar(card,Modifier.size(60.dp))
            }
        }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal=4.dp,vertical=8.dp)){
            Headline(if(one)"Which one is right?" else "Which ones are right?");Spacer(Modifier.height(6.dp))
            Soft("This was changed in two places. Both versions are kept until you choose.")
            for(o in choice.open){
                Text(o.label,Modifier.padding(top=20.dp,bottom=2.dp),style=MaterialTheme.typography.titleSmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
                for((id,value,from) in listOf(Triple(Take.MINE,o.mine,"On this phone"+if(at>0)", "+SyncState.clock(at) else ""),Triple(Take.THEIRS,o.theirs,"From another device")))
                    Row(Modifier.fillMaxWidth().selectable(take[o.id]==id,!busy,Role.RadioButton){take=take+(o.id to id)}.padding(vertical=10.dp).heightIn(min=48.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(14.dp)){
                        GcGlyph(if(id==Take.MINE)R.drawable.kl_phone else R.drawable.gc_sync,null)
                        Column(Modifier.weight(1f)){Text(value,style=MaterialTheme.typography.titleMedium);Text(from,style=MaterialTheme.typography.bodyMedium,color=MaterialTheme.colorScheme.onSurfaceVariant)}
                        RadioButton(take[o.id]==id,null,enabled=!busy)
                    }
            }
            if(choice.also.isNotEmpty())Strip(R.drawable.gc_check,"Already put together",choice.also.joinToString(", "),Modifier.padding(top=16.dp))
            Spacer(Modifier.height(20.dp))
            BigButton(if(one)"Keep this" else "Keep these",enabled=!busy&&choice.open.all{it.id in take}){onKeep(take)}
            Spacer(Modifier.height(10.dp));BigButton("Keep both as two people",tonal=true,enabled=!busy,onClick=onBoth)
        }
    }
}

/** What is true about syncing, at the top of the settings. */
@Composable internal fun SyncSettings(store:Store,busy:Boolean,onSignIn:(String,String,String)->Unit,onAuto:(Boolean)->Unit,onBackup:()->Unit){
    val account=store.account?:return;val count=store.people.count{!it.card.group&&!it.card.trashed}
    Column(Modifier.padding(horizontal=4.dp),verticalArrangement=Arrangement.spacedBy(10.dp)){
        if(!account.synced){
            Strip(R.drawable.kl_phone,"Only on this phone",SyncState.people(count)+". If this phone is lost, or the app's data is cleared, they are gone."){StripButton("Back up",!busy&&count>0,onBackup)}
            Text("Keep them on all your devices",Modifier.padding(top=10.dp),style=MaterialTheme.typography.titleMedium)
            Text("Sign in to GoreeCloud DAV with a device password. What you have here goes to your address book there.",style=MaterialTheme.typography.bodyMedium,color=MaterialTheme.colorScheme.onSurfaceVariant)
            SignInForm(null,"",busy,onSignIn)
        }else{
            Strip(store.told)
            if(!store.signedIn&&store.phase!=Phase.RUNNING)SignInForm(account.server,account.user,busy,onSignIn)
            for((icon,title,text) in listOf(Triple(R.drawable.kl_key,account.user,(if(store.signedIn)"Signed in to " else "Not signed in right now, ")+account.server.removePrefix("https://")),
                Triple(R.drawable.kl_phone,SyncState.people(count)+if(store.ledger?.kept==true)" on this phone" else " open right now",if(store.ledger?.kept==true)"They open without a connection" else "Nothing is kept here when you close Contacts")))
                Row(Modifier.fillMaxWidth().padding(vertical=6.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(16.dp)){GcGlyph(icon,null);Column{Text(title,style=MaterialTheme.typography.titleMedium);Text(text,style=MaterialTheme.typography.bodyMedium,color=MaterialTheme.colorScheme.onSurfaceVariant)}}
            LabeledSwitch("Sync by itself","While Contacts is open, and when you come back.",store.meta.auto,!busy,onAuto)
            if(store.signedIn)BigButton(if(store.phase==Phase.RUNNING)"Syncing…" else "Sync now",tonal=true,enabled=!busy&&store.phase!=Phase.RUNNING){store.sync(true)}
        }
    }
}
/** Changes still wait, and somebody signs out. The safe answer comes first. */
@Composable internal fun NotSentDialog(names:List<String>,count:Int,properties:androidx.compose.ui.window.DialogProperties,onSend:()->Unit,onFile:()->Unit,onLose:()->Unit,onCancel:()->Unit){
    val one=count==1;val who=if(names.size>4)names.take(3).joinToString(", ")+" and ${names.size-3} more" else if(names.size==2)names.joinToString(" and ") else names.joinToString(", ")
    AlertDialog(onDismissRequest=onCancel,properties=properties,title={Text(if(one)"One change was not sent yet" else "$count changes were not sent yet")},text={
        Column(verticalArrangement=Arrangement.spacedBy(10.dp)){
            Text("$who. If you sign out now, ${if(one)"this change is" else "these changes are"} lost. Everything else is safe in DAV.");Spacer(Modifier.height(4.dp))
            BigButton(if(one)"Send it first" else "Send them first",onClick=onSend);BigButton(if(one)"Save it in a file" else "Save them in a file",tonal=true,onClick=onFile)
            TextButton(onLose,Modifier.fillMaxWidth().heightIn(min=48.dp),colors=ButtonDefaults.textButtonColors(contentColor=MaterialTheme.colorScheme.error)){Text(if(one)"Sign out and lose it" else "Sign out and lose them")}
        }
    },confirmButton={TextButton(onCancel){Text("Cancel")}})
}
