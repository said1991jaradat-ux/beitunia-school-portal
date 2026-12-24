const materials=[
 {name:"اللغة العربية",branch:"أدبي",icon:"📖",desc:"المطالعة والقواعد والعروض والتعبير، والأدب والبلاغة",teacher:"عبد الرحمن انجاص"},
 {name:"اللغة الإنجليزية",branch:"أدبي",icon:"🌐",desc:"كتاب الطالب وكتاب Reading Plus والمهارات اللغوية",teacher:"تيسير ابو العجين"},
 {name:"الرياضيات",branch:"أدبي",icon:"➗",desc:"الوحدات والدروس والتدريبات وأسئلة المراجعة"},
 {name:"التربية الإسلامية",branch:"أدبي",icon:"📘",desc:"الدروس والقيم والأنشطة وأسئلة المراجعة"},
 {name:"الدراسات التاريخية",branch:"أدبي",icon:"🏛️",desc:"الوحدات التاريخية والأحداث والشخصيات وأسئلة المراجعة"},
 {name:"الدراسات الجغرافية",branch:"أدبي",icon:"🌍",desc:"الموضوعات والخرائط والظواهر الجغرافية والأنشطة"},
 {name:"الثقافة العلمية",branch:"أدبي",icon:"🔬",desc:"المفاهيم العلمية والتطبيقات والأنشطة وأسئلة المراجعة"},
 {name:"التكنولوجيا",branch:"أدبي",icon:"💻",desc:"الموضوعات التقنية والتطبيقات والمهارات العملية",teacher:"سعيد جردات"}
];

const SUPABASE_URL="https://wafnazyfcwbqeerhntna.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_kwOS3JAUKWEXGkc2_SUzPQ_uPs8hgJm";
const supabaseClient=window.supabase?.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
let currentProfile=null;
let remoteQuestionRows=[];
let subjectIdByName={};
let pendingQuestionRows=[];
let loginRole="student";

function showView(id){document.querySelectorAll(".view").forEach(v=>v.classList.remove("active"));document.getElementById(id)?.classList.add("active");window.scrollTo({top:0,behavior:"smooth"});}
function toast(msg){const el=document.getElementById("toast");if(!el)return;el.textContent=msg;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),3500);}
function renderMaterials(list=materials){const grid=document.getElementById("materialGrid");if(!grid)return;grid.innerHTML=list.map(m=>`<article class="material-card"><div class="subject-icon">${m.icon}</div><h3>${m.name}</h3><p>${m.desc}</p>${m.teacher?`<p class="subject-teacher">المعلم: <strong>${m.teacher}</strong></p>`:""}<span class="tag">الفرع ${m.branch}</span><div style="margin-top:15px"><button type="button" onclick="toast('سيتم إضافة ملفات المادة بعد تجهيز محتواها')">عرض الملفات التعليمية</button></div></article>`).join("");}
function filterMaterials(){const q=(document.getElementById("materialSearch")?.value||"").trim();const b=document.getElementById("branchFilter")?.value||"all";renderMaterials(materials.filter(m=>(m.name.includes(q)||m.desc.includes(q))&&(b==="all"||m.branch===b)));}
function openLogin(role){loginRole=role;document.getElementById("loginEyebrow").textContent=role==="teacher"?"بوابة المعلم":"بوابة الطالب";document.getElementById("loginTitle").textContent=role==="teacher"?"تسجيل دخول المعلم":"تسجيل دخول الطالب";document.getElementById("loginDescription").textContent=role==="teacher"?"أدخل البريد الإلكتروني وكلمة المرور لحساب المعلم أو المدير.":"تسجيل دخول الطلبة سيتم تفعيله مع تجهيز نظام الامتحانات.";document.getElementById("loginSymbol").textContent=role==="teacher"?"✎":"🎓";document.getElementById("loginModal").classList.add("open");}
function closeLogin(){document.getElementById("loginModal")?.classList.remove("open");}
function qNorm(v){return String(v??"").trim().toLowerCase().replace(/[\u064B-\u065F\u0670]/g,"").replace(/[ـ\s_]+/g," ");}
function qEscape(v){return String(v??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));}
const qAliases={unit_lesson:["الوحدة / الدرس","الوحدة/الدرس","الوحدة والدرس"],question:["نص السؤال"],a:["الخيار 1"],b:["الخيار 2"],c:["الخيار 3"],d:["الخيار 4"],answer:["الإجابة الصحيحة","الاجابة الصحيحة"]};
function qField(row,key){const aliases=qAliases[key].map(qNorm);const found=Object.keys(row).find(k=>aliases.includes(qNorm(k)));return found===undefined?"":String(row[found]??"").trim();}
function questionFingerprint(q){const o=q.options||{};const opts=Array.isArray(o)?o:[o.A??"",o.B??"",o.C??"",o.D??""];return [qNorm(q.subject||""),qNorm(q.unit_lesson||[q.unit_name,q.lesson_name].filter(Boolean).join(" / ")),qNorm(q.question_text||""),...opts.map(qNorm),qNorm(q.correct_answer??"")].join("|");}
function readQuestionBank(){return remoteQuestionRows;}
function refreshSavedQuestionCount(){const el=document.getElementById("savedQuestionCount");if(el)el.textContent=currentProfile?"إجمالي الأسئلة المشتركة: "+remoteQuestionRows.length:"سجّل الدخول لعرض بنك الأسئلة المشترك.";}

async function handleQuestionFile(event){
 const file=event.target.files?.[0];if(!file)return;
 const status=document.getElementById("questionUploadStatus");status.className="upload-status";status.textContent="جارٍ قراءة الملف...";document.getElementById("questionFileName").textContent=file.name;document.getElementById("importQuestionsBtn").disabled=true;pendingQuestionRows=[];
 try{
  if(!currentProfile)throw new Error("سجّل الدخول بحساب معلم أو مدير أولاً.");
  const subject=document.getElementById("questionSubject")?.value;if(!subject)throw new Error("اختر المادة أولاً.");
  if(!window.XLSX)throw new Error("تعذّر تحميل قارئ Excel. حدّث الصفحة وحاول مجدداً.");
  const wb=XLSX.read(await file.arrayBuffer(),{type:"array"});const sheet=wb.Sheets[wb.SheetNames[0]];const rows=XLSX.utils.sheet_to_json(sheet,{defval:"",raw:false});if(!rows.length)throw new Error("الملف فارغ أو لا يحتوي أسئلة.");
  pendingQuestionRows=rows.map((r,i)=>{const unitLesson=qField(r,"unit_lesson"),question=qField(r,"question"),options={A:qField(r,"a"),B:qField(r,"b"),C:qField(r,"c"),D:qField(r,"d")},answer=qField(r,"answer"),issues=[];if(!question)issues.push("نص السؤال مفقود");if(Object.values(options).some(x=>!x))issues.push("يجب تعبئة الخيارات الأربعة");if(!answer)issues.push("الإجابة الصحيحة مفقودة");else if(!Object.values(options).some(x=>qNorm(x)===qNorm(answer)))issues.push("نص الإجابة لا يطابق أي خيار");const parts=unitLesson.split("/").map(x=>x.trim());return{rowNumber:i+2,subject,unit:parts[0]||"",lesson:parts.slice(1).join(" / "),unitLesson,question,options,answer,issues};});
  renderQuestionPreview();const invalid=pendingQuestionRows.filter(q=>q.issues.length).length;status.className="upload-status "+(invalid?"error":"success");status.textContent="تمت قراءة "+pendingQuestionRows.length+" سؤالاً. "+(invalid?"يوجد "+invalid+" صفوف تحتاج إلى تصحيح.":"كل الأسئلة اجتازت التحقق.");document.getElementById("importQuestionsBtn").disabled=invalid>0;
 }catch(err){status.className="upload-status error";status.textContent=err.message;document.getElementById("questionPreviewWrap").hidden=true;}
}
function renderQuestionPreview(){const wrap=document.getElementById("questionPreviewWrap"),body=document.getElementById("questionPreviewBody");wrap.hidden=false;document.getElementById("questionPreviewCount").textContent="("+pendingQuestionRows.length+")";body.innerHTML=pendingQuestionRows.slice(0,100).map(q=>'<tr class="'+(q.issues.length?"row-error":"")+'"><td>'+q.rowNumber+'</td><td>'+qEscape(q.subject)+'</td><td>'+qEscape(q.question)+'</td><td>اختيار من متعدد</td><td>'+qEscape(q.answer)+'</td><td>'+(q.issues.length?qEscape(q.issues.join("، ")):"سليم")+'</td></tr>').join("");if(pendingQuestionRows.length>100)body.insertAdjacentHTML("beforeend",'<tr><td colspan="6">تُعرض أول 100 نتيجة فقط.</td></tr>');}

async function importQuestionRows(){
 if(!currentProfile){toast("سجّل الدخول أولاً.");return;}
 if(!pendingQuestionRows.length||pendingQuestionRows.some(q=>q.issues.length))return;
 const button=document.getElementById("importQuestionsBtn");button.disabled=true;
 try{
  const known=new Set(remoteQuestionRows.map(questionFingerprint));const batch=[];let duplicates=0;
  for(const q of pendingQuestionRows){const row={subject:q.subject,unit_lesson:q.unitLesson,question_text:q.question,options:q.options,correct_answer:q.answer};const key=questionFingerprint(row);if(known.has(key)){duplicates++;continue;}known.add(key);const subject_id=subjectIdByName[q.subject];if(!subject_id)throw new Error("المادة غير موجودة في قاعدة البيانات: "+q.subject);batch.push({subject_id,created_by:currentProfile.id,unit_name:q.unit,lesson_name:q.lesson,question_text:q.question,question_type:"mcq",options:q.options,correct_answer:q.answer,points:1});}
  let added=0;
  for(const row of batch){const {error}=await supabaseClient.from("questions").insert(row);if(error){if(error.code==="23505"){duplicates++;continue;}throw error;}added++;}
  pendingQuestionRows=[];document.getElementById("questionPreviewWrap").hidden=true;document.getElementById("questionFile").value="";document.getElementById("questionFileName").textContent="لم يتم اختيار ملف بعد";document.getElementById("questionUploadStatus").className="upload-status success";document.getElementById("questionUploadStatus").textContent="تم حفظ "+added+" سؤالاً في البنك المشترك، وتجاوز "+duplicates+" سؤالاً مكرراً.";await loadRemoteQuestionBank();toast("تم حفظ الأسئلة في قاعدة البيانات المشتركة.");
 }catch(err){toast("تعذر حفظ الأسئلة: "+(err.message||"خطأ غير معروف"));button.disabled=false;}
}
function renderQuestionBank(){
 const body=document.getElementById("questionBankBody");if(!body)return;
 const query=(document.getElementById("bankSearch")?.value||"").trim().toLowerCase();const subject=document.getElementById("bankSubjectFilter")?.value||"";
 const visible=remoteQuestionRows.map((q,index)=>({...q,_index:index})).filter(q=>(!subject||q.subject===subject)&&(!query||[q.question_text,q.unit_lesson,q.unit_name,q.lesson_name,q.subject].join(" ").toLowerCase().includes(query)));
 document.getElementById("bankSummary").textContent="عدد الأسئلة: "+remoteQuestionRows.length+" | المعروض: "+visible.length;
 body.innerHTML=visible.map(q=>'<tr><td>'+(q._index+1)+'</td><td>'+qEscape(q.subject)+'</td><td>'+qEscape(q.unit_lesson||"—")+'</td><td>'+qEscape(q.question_text)+'</td><td>'+qEscape(q.correct_answer)+'</td><td><div class="bank-actions"><button type="button" onclick="editBankQuestion('+q._index+')">تعديل</button><button type="button" class="delete-question" onclick="deleteBankQuestion('+q._index+')">حذف</button></div></td></tr>').join("");
 document.getElementById("bankEmpty").hidden=visible.length>0;
}
function editBankQuestion(index){
 const q=remoteQuestionRows[index];if(!q)return;const o=q.options||{};
 let modal=document.getElementById("bankEditModal");if(!modal){modal=document.createElement("div");modal.id="bankEditModal";modal.className="bank-edit-overlay";document.body.appendChild(modal);}
 modal.innerHTML='<div class="bank-edit-dialog" role="dialog" aria-modal="true"><div class="bank-edit-head"><div><span class="eyebrow">تعديل السؤال</span><h2>تعديل بيانات السؤال كاملة</h2><p>عدّل السؤال والخيارات والإجابة في نموذج واحد.</p></div><button type="button" class="bank-edit-close" onclick="closeBankEditor()">×</button></div><form onsubmit="saveBankQuestion(event,'+index+')"><label>الوحدة / الدرس<input id="editBankUnit" value="'+qEscape(q.unit_lesson||"")+'" required></label><label>نص السؤال<textarea id="editBankQuestion" rows="3" required>'+qEscape(q.question_text)+'</textarea></label><div class="bank-edit-options"><label>الخيار 1<input id="editBankA" value="'+qEscape(o.A||"")+'" required></label><label>الخيار 2<input id="editBankB" value="'+qEscape(o.B||"")+'" required></label><label>الخيار 3<input id="editBankC" value="'+qEscape(o.C||"")+'" required></label><label>الخيار 4<input id="editBankD" value="'+qEscape(o.D||"")+'" required></label></div><label>الإجابة الصحيحة<input id="editBankAnswer" value="'+qEscape(q.correct_answer||"")+'" required></label><div class="bank-edit-actions"><button type="button" class="bank-edit-cancel" onclick="closeBankEditor()">إلغاء</button><button type="submit" class="primary-btn">حفظ التعديلات</button></div></form></div>';
 modal.classList.add("open");
}
function closeBankEditor(){document.getElementById("bankEditModal")?.classList.remove("open");}
async function saveBankQuestion(event,index){
 event.preventDefault();const q=remoteQuestionRows[index];if(!q)return;const get=id=>document.getElementById(id)?.value.trim()||"";
 const question=get("editBankQuestion"),unit=get("editBankUnit"),options={A:get("editBankA"),B:get("editBankB"),C:get("editBankC"),D:get("editBankD")},answer=get("editBankAnswer");
 if(!question||!unit||Object.values(options).some(x=>!x)||!Object.values(options).some(x=>qNorm(x)===qNorm(answer))){toast("تحقق من تعبئة الحقول وأن الإجابة تطابق أحد الخيارات.");return;}
 const parts=unit.split("/").map(x=>x.trim());const {error}=await supabaseClient.from("questions").update({question_text:question,options,correct_answer:answer,unit_name:parts[0]||"",lesson_name:parts.slice(1).join(" / ")}).eq("id",q.id);
 if(error){toast("تعذر التحديث: "+error.message);return;}closeBankEditor();await loadRemoteQuestionBank();toast("تم تحديث السؤال المشترك.");
}
async function deleteBankQuestion(index){
 const q=remoteQuestionRows[index];if(!q||!confirm("هل تريد حذف السؤال من بنك المدرسة المشترك؟"))return;
 const {error}=await supabaseClient.from("questions").delete().eq("id",q.id);if(error){toast("تعذر الحذف: "+error.message);return;}await loadRemoteQuestionBank();toast("تم حذف السؤال.");
}
function setQuestionAccess(message){
 const allowed=!!currentProfile&&["teacher","admin"].includes(currentProfile.role);
 ["question-upload-panel","question-bank-panel"].forEach(cls=>{const el=document.querySelector("."+cls);if(el)el.style.display=allowed?"":"none";});
 const features=document.querySelector(".teacher-features");if(features)features.style.display=allowed?"":"none";
 const p=document.querySelector("#teacher .page-heading p");if(p)p.textContent=message||(allowed?"تم تسجيل الدخول إلى بنك الأسئلة المشترك.":"يلزم تسجيل الدخول بحساب معلم أو مدير للوصول إلى بنك الأسئلة.");
 let action=document.getElementById("teacherLoginAction");
 if(!allowed){if(!action){action=document.createElement("button");action.id="teacherLoginAction";action.className="primary-btn";action.textContent="تسجيل دخول المعلم";action.onclick=()=>openLogin("teacher");p?.parentElement.appendChild(action);}}
 else if(action)action.remove();
 let signout=document.getElementById("teacherSignOut");
 if(allowed){if(!signout){signout=document.createElement("button");signout.id="teacherSignOut";signout.className="outline-btn";signout.textContent="تسجيل الخروج";signout.onclick=signOut;document.querySelector("#teacher .page-heading")?.appendChild(signout);}}
 else if(signout)signout.remove();
}
async function loadRemoteSubjects(){const {data,error}=await supabaseClient.from("subjects").select("id,name").eq("branch","أدبي");if(error)throw error;subjectIdByName=Object.fromEntries((data||[]).map(s=>[s.name,s.id]));}
function remoteToLocal(q){const options=q.options||{};const answer=typeof q.correct_answer==="string"?q.correct_answer:(q.correct_answer?.text??q.correct_answer??"");return{...q,subject:q.subjects?.name||"",unit_lesson:[q.unit_name,q.lesson_name].filter(Boolean).join(" / "),correct_answer:answer,options};}
async function loadRemoteQuestionBank(){const {data,error}=await supabaseClient.from("questions").select("id,subject_id,unit_name,lesson_name,question_text,question_type,options,correct_answer,points,explanation,created_at,subjects(name)").order("created_at",{ascending:false});if(error)throw error;remoteQuestionRows=(data||[]).map(remoteToLocal);renderQuestionBank();refreshSavedQuestionCount();}
async function demoLogin(event){
 event.preventDefault();if(loginRole!=="teacher"){toast("تسجيل دخول الطلبة سيتم تفعيله عند تجهيز نظام الامتحانات.");return;}
 if(!supabaseClient){toast("تعذر تحميل الاتصال بقاعدة البيانات. حدّث الصفحة.");return;}
 const form=event.currentTarget,email=form.querySelector('input[autocomplete="username"]')?.value.trim(),password=form.querySelector('input[type="password"]')?.value,button=form.querySelector('button[type="submit"]');
 if(!email||!password){toast("أدخل البريد الإلكتروني وكلمة المرور.");return;}button.disabled=true;
 try{
  const {data,error}=await supabaseClient.auth.signInWithPassword({email,password});if(error)throw error;
  const {data:profile,error:profileError}=await supabaseClient.from("profiles").select("id,full_name,role,branch").eq("id",data.user.id).single();if(profileError)throw new Error("تم تسجيل الدخول لكن تعذر العثور على ملف الصلاحيات في profiles.");
  if(!["teacher","admin"].includes(profile.role))throw new Error("هذا الحساب غير مخوّل بإدارة بنك الأسئلة.");
  currentProfile=profile;await loadRemoteSubjects();await loadRemoteQuestionBank();closeLogin();showView("teacher");setQuestionAccess("مرحباً "+profile.full_name+"، بنك الأسئلة متصل بقاعدة البيانات المشتركة.");toast("تم تسجيل الدخول بنجاح.");
 }catch(err){toast(err.message||"تعذر تسجيل الدخول.");}finally{button.disabled=false;}
}
async function signOut(){await supabaseClient.auth.signOut();currentProfile=null;remoteQuestionRows=[];setQuestionAccess();refreshSavedQuestionCount();toast("تم تسجيل الخروج.");}
async function restoreAuthSession(){
 if(!supabaseClient){setQuestionAccess("تعذر تحميل مكتبة الاتصال بقاعدة البيانات.");return;}
 const {data:{session}}=await supabaseClient.auth.getSession();
 if(session){const {data:profile}=await supabaseClient.from("profiles").select("id,full_name,role,branch").eq("id",session.user.id).maybeSingle();if(profile&&["teacher","admin"].includes(profile.role)){currentProfile=profile;try{await loadRemoteSubjects();await loadRemoteQuestionBank();setQuestionAccess("مرحباً "+profile.full_name+"، بنك الأسئلة متصل.");}catch(err){toast("تعذر تحميل بنك الأسئلة: "+err.message);}}}
 supabaseClient.auth.onAuthStateChange((event)=>{if(event==="SIGNED_OUT"){currentProfile=null;remoteQuestionRows=[];setQuestionAccess();refreshSavedQuestionCount();renderQuestionBank();}});
 setQuestionAccess();refreshSavedQuestionCount();renderQuestionBank();
}
renderMaterials();
restoreAuthSession();
