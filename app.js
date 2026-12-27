const materials=[
 {name:"اللغة العربية",branch:"أدبي",icon:"📖",desc:"المطالعة والقواعد والعروض والتعبير، والأدب والبلاغة",teacher:"عبد الرحمن انجاص"},
 {name:"اللغة الإنجليزية",branch:"أدبي",icon:"🌐",desc:"كتاب الطالب وكتاب Reading Plus والمهارات اللغوية",teacher:"تيسير ابو العجين"},
 {name:"الرياضيات",branch:"أدبي",icon:"➗",desc:"الوحدات والدروس والتدريبات وأسئلة المراجعة"},
 {name:"التربية الإسلامية",branch:"أدبي",icon:"📘",desc:"الدروس والقيم والأنشطة وأسئلة المراجعة"},
 {name:"الدراسات التاريخية",branch:"أدبي",icon:"🏛️",desc:"الوحدات التاريخية والأحداث والشخصيات وأسئلة المراجعة"},
 {name:"الدراسات الجغرافية",branch:"أدبي",icon:"🌍",desc:"الموضوعات والخرائط والظواهر الجغرافية والأنشطة"},
 {name:"الثقافة العلمية",branch:"أدبي",icon:"🔬",desc:"المفاهيم العلمية والتطبيقات والأنشطة وأسئلة المراجعة"},
 {name:"التكنولوجيا",branch:"أدبي",icon:"💻",desc:"الموضوعات التقنية والتطبيقات والمهارات العملية",teacher:"سعيد جرادات"}
];

const SUPABASE_URL="https://wafnazyfcwbqeerhntna.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_kwOS3JAUKWEXGkc2_SUzPQ_uPs8hgJm";
const supabaseClient=window.supabase?.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
let currentProfile=null;
let currentUserEmail="";
let publicTeacherNamesBySubject={};
let remoteQuestionRows=[];
let subjectIdByName={};
let teacherSubjectIds=[];
let pendingQuestionRows=[];
let teacherMaterialRows=[];
let loginRole="student";

function showView(id){document.querySelectorAll(".view").forEach(v=>v.classList.remove("active"));document.getElementById(id)?.classList.add("active");window.scrollTo({top:0,behavior:"smooth"});}
function toast(msg){const el=document.getElementById("toast");if(!el)return;el.textContent=msg;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),3500);}
function renderMaterials(list=materials){
 const grid=document.getElementById("materialGrid");if(!grid)return;
 grid.innerHTML=list.map(m=>{
  const names=publicTeacherNamesBySubject[m.name]||(m.teacher?[m.teacher]:[]);
  return `<article class="material-card"><div class="subject-icon">${m.icon}</div><h3>${m.name}</h3><p>${m.desc}</p>${names.length?`<p class="subject-teacher">المعلم${names.length>1?"ون":""}: <strong>${names.map(qEscape).join("، ")}</strong></p>`:""}<span class="tag">الفرع ${m.branch}</span><div style="margin-top:15px"><button type="button" onclick="openPublicSubjectMaterials('${qEscape(m.name)}')">عرض الدروس والملفات</button></div></article>`;
 }).join("");
}
async function loadPublicTeacherNames(){
 const manualNames={"الثقافة العلمية":["غادة براهمة"]};
 const applyManualNames=()=>{
  Object.entries(manualNames).forEach(([subject,names])=>{
   const current=publicTeacherNamesBySubject[subject]||[];
   publicTeacherNamesBySubject[subject]=[...new Set([...current,...names])];
  });
 };
 applyManualNames();
 if(!supabaseClient){renderMaterials();return;}
 try{
  const {data,error}=await supabaseClient.rpc("public_subject_teacher_names");
  if(error)throw error;
  publicTeacherNamesBySubject={};
  (data||[]).forEach(row=>{publicTeacherNamesBySubject[row.subject_name]=row.teacher_names||[];});
  applyManualNames();
  const q=(document.getElementById("materialSearch")?.value||"").trim(),branch=document.getElementById("branchFilter")?.value||"all";
  renderMaterials(materials.filter(m=>(m.name.includes(q)||m.desc.includes(q))&&(branch==="all"||m.branch===branch)));
 }catch(err){
  applyManualNames();
  console.warn("تعذر تحميل أسماء المعلمين:",err.message);
  renderMaterials();
 }
}
function filterMaterials(){const q=(document.getElementById("materialSearch")?.value||"").trim();const b=document.getElementById("branchFilter")?.value||"all";renderMaterials(materials.filter(m=>(m.name.includes(q)||m.desc.includes(q))&&(b==="all"||m.branch===b)));}
async function openPublicSubjectMaterials(subjectName){
 let modal=document.getElementById("publicSubjectMaterialsModal");
 if(!modal){modal=document.createElement("div");modal.id="publicSubjectMaterialsModal";modal.className="bank-edit-overlay";modal.innerHTML='<div class="bank-edit-dialog" role="dialog" aria-modal="true" style="max-width:850px;max-height:85vh;overflow:auto"><div class="bank-edit-head"><div><span class="eyebrow">المكتبة التعليمية</span><h2 id="publicSubjectMaterialsTitle"></h2><p>الدروس والملفات التي نشرها معلمو المادة.</p></div><button type="button" class="bank-edit-close" onclick="closePublicSubjectMaterials()">×</button></div><div id="publicSubjectMaterialsBody"></div></div>';document.body.appendChild(modal);}
 modal.querySelector("#publicSubjectMaterialsTitle").textContent=subjectName;
 const body=modal.querySelector("#publicSubjectMaterialsBody");body.innerHTML='<p class="upload-status">جارٍ تحميل المحتوى المنشور...</p>';modal.classList.add("open");
 try{
  const {data,error}=await supabaseClient.from("materials").select("id,title,description,unit_name,lesson_name,content_text,external_url,material_type,file_path,created_at,subjects!inner(name)").eq("is_published",true).eq("subjects.name",subjectName).order("created_at",{ascending:false});
  if(error)throw error;
  if(!data?.length){body.innerHTML='<div class="bank-empty">لا توجد دروس أو ملفات منشورة لهذه المادة حالياً.</div>';return;}
  const grouped={};data.forEach(item=>{const unit=item.unit_name||"مواد إضافية";(grouped[unit]??=[]).push(item);});
  let html="";
  for(const [unit,items] of Object.entries(grouped)){
   html+='<section class="question-bank-panel" style="margin:14px 0;padding:16px"><h3>'+qEscape(unit)+'</h3>';
   for(const item of items){
    html+='<article class="exam-list-item" style="display:block;margin:10px 0"><strong>'+qEscape(item.lesson_name?item.lesson_name+" — "+item.title:item.title)+'</strong>';
    if(item.description)html+='<p>'+qEscape(item.description)+'</p>';
    if(item.content_text)html+='<div style="white-space:pre-wrap;line-height:1.9;margin:10px 0">'+qEscape(item.content_text)+'</div>';
    if(item.external_url)html+='<p><a href="'+qEscape(item.external_url)+'" target="_blank" rel="noopener noreferrer">فتح الرابط أو الفيديو ↗</a></p>';
    if(item.file_path){
     const {data:signed,error:signedError}=await supabaseClient.storage.from("learning-materials").createSignedUrl(item.file_path,3600);
     if(!signedError&&signed?.signedUrl)html+='<p><a href="'+qEscape(signed.signedUrl)+'" target="_blank" rel="noopener noreferrer">فتح / تنزيل الملف ↗</a></p>';
     else html+='<p class="upload-status error">تعذر فتح الملف حالياً؛ تحقق من صلاحية قراءة ملفات المحتوى المنشور.</p>';
    }
    html+='</article>';
   }
   html+='</section>';
  }
  body.innerHTML=html;
 }catch(err){body.innerHTML='<p class="upload-status error">تعذر تحميل محتوى المادة: '+qEscape(err.message)+'</p>';}
}
function closePublicSubjectMaterials(){document.getElementById("publicSubjectMaterialsModal")?.classList.remove("open");}
function openLogin(role){loginRole=role;document.getElementById("loginEyebrow").textContent=role==="teacher"?"بوابة المعلم":"بوابة الطالب";document.getElementById("loginTitle").textContent=role==="teacher"?"تسجيل دخول المعلم":"تسجيل دخول الطالب";document.getElementById("loginDescription").textContent=role==="teacher"?"أدخل البريد الإلكتروني وكلمة المرور لحساب المعلم أو المدير.":"أدخل بيانات حساب الطالب المدرسي لعرض الامتحانات المتاحة.";document.getElementById("loginSymbol").textContent=role==="teacher"?"✎":"🎓";document.getElementById("loginModal").classList.add("open");}
function closeLogin(){document.getElementById("loginModal")?.classList.remove("open");}
function qNorm(v){return String(v??"").trim().toLowerCase().replace(/[\u064B-\u065F\u0670]/g,"").replace(/[ـ\s_]+/g," ");}
function qEscape(v){return String(v??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));}
const qAliases={unit_lesson:["الوحدة / الدرس","الوحدة/الدرس","الوحدة والدرس"],question:["نص السؤال"],a:["الخيار 1"],b:["الخيار 2"],c:["الخيار 3"],d:["الخيار 4"],answer:["الإجابة الصحيحة","الاجابة الصحيحة"]};
function qField(row,key){const aliases=qAliases[key].map(qNorm);const found=Object.keys(row).find(k=>aliases.includes(qNorm(k)));return found===undefined?"":String(row[found]??"").trim();}
function questionFingerprint(q){const o=q.options||{};const opts=Array.isArray(o)?o:[o.A??"",o.B??"",o.C??"",o.D??""];return [qNorm(q.subject||""),qNorm(q.unit_lesson||[q.unit_name,q.lesson_name].filter(Boolean).join(" / ")),qNorm(q.question_text||""),...opts.map(qNorm),qNorm(q.correct_answer??"")].join("|");}
function readQuestionBank(){return remoteQuestionRows;}
async function refreshSavedQuestionCount(){const el=document.getElementById("savedQuestionCount");if(!el)return;if(!currentProfile){el.textContent="سجّل الدخول لعرض بنك الأسئلة المشترك.";return;}el.textContent="جارٍ حساب إجمالي الأسئلة المشتركة...";const {count,error}=await supabaseClient.from("questions").select("id",{count:"exact",head:true});if(error){el.textContent="تعذر حساب إجمالي الأسئلة حالياً.";console.error("Question count error:",error);return;}el.textContent="إجمالي الأسئلة المشتركة: "+Number(count||0).toLocaleString("ar");}

async function handleQuestionFile(event){
 const file=event.target.files?.[0];if(!file)return;
 const status=document.getElementById("questionUploadStatus");status.className="upload-status";status.textContent="جارٍ قراءة الملف...";document.getElementById("questionFileName").textContent=file.name;document.getElementById("importQuestionsBtn").disabled=true;pendingQuestionRows=[];
 try{
  if(!currentProfile)throw new Error("سجّل الدخول بحساب معلم أو مدير أولاً.");
  const subject=document.getElementById("questionSubject")?.value;if(!subject||!subjectIdByName[subject])throw new Error("اختر مادة مسندة إلى حسابك أولاً.");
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
  const subjectIds=[...new Set(pendingQuestionRows.map(q=>subjectIdByName[q.subject]).filter(Boolean))];
  if(!subjectIds.length)throw new Error("لم يتم تحديد مادة صالحة للاستيراد.");
  if(currentProfile.role==="teacher"&&subjectIds.some(id=>!teacherSubjectIds.includes(id)))throw new Error("توجد مادة غير مسندة إلى حسابك.");
  const existingTexts=new Set();
  for(const subject_id of subjectIds){
   for(let from=0;;from+=1000){
    const {data,error}=await supabaseClient.from("questions").select("question_text").eq("subject_id",subject_id).range(from,from+999);
    if(error)throw error;
    const page=data||[];
    page.forEach(q=>existingTexts.add(subject_id+"|"+qNorm(q.question_text)));
    if(page.length<1000)break;
   }
  }
  const batch=[];let duplicates=0;
  for(const q of pendingQuestionRows){
   const subject_id=subjectIdByName[q.subject];
   if(!subject_id||(currentProfile.role==="teacher"&&!teacherSubjectIds.includes(subject_id)))throw new Error("المادة غير مسندة إلى حسابك: "+q.subject);
   const textKey=subject_id+"|"+qNorm(q.question);
   if(existingTexts.has(textKey)){duplicates++;continue;}
   existingTexts.add(textKey);
   batch.push({subject_id,created_by:currentProfile.id,unit_name:q.unit,lesson_name:q.lesson,question_text:q.question,question_type:"mcq",options:q.options,correct_answer:q.answer,points:1});
  }
  let added=0;
  for(const row of batch){const {error}=await supabaseClient.from("questions").insert(row);if(error){if(error.code==="23505"){duplicates++;continue;}throw error;}added++;}
  pendingQuestionRows=[];document.getElementById("questionPreviewWrap").hidden=true;document.getElementById("questionFile").value="";document.getElementById("questionFileName").textContent="لم يتم اختيار ملف بعد";document.getElementById("questionUploadStatus").className="upload-status success";document.getElementById("questionUploadStatus").textContent="تم حفظ "+added+" سؤالاً جديداً، وتجاوز "+duplicates+" سؤالاً موجوداً بنفس النص.";await loadRemoteQuestionBank();toast("تم حفظ الأسئلة الجديدة وتجاوز المكرر.");
 }catch(err){toast("تعذر حفظ الأسئلة: "+(err.message||"خطأ غير معروف"));button.disabled=false;}
}
function downloadQuestionTemplate(){
 if(!window.XLSX){toast("تعذر تحميل أداة إنشاء ملف Excel.");return;}
 const headers=["الوحدة / الدرس","نص السؤال","الخيار 1","الخيار 2","الخيار 3","الخيار 4","الإجابة الصحيحة"];
 const ws=XLSX.utils.aoa_to_sheet([headers]);
 ws["!cols"]=[{wch:22},{wch:48},{wch:24},{wch:24},{wch:24},{wch:24},{wch:26}];
 const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"الأسئلة");XLSX.writeFile(wb,"نموذج_أسئلة_مدرسة_بيتونيا.xlsx");
}
function renderManualQuestionPanel(){
 if(!currentProfile||!["teacher","admin"].includes(currentProfile.role))return;
 let panel=document.getElementById("manualQuestionPanel");
 if(!panel){panel=document.createElement("section");panel.id="manualQuestionPanel";panel.className="question-upload-panel";document.querySelector("#teacher .question-upload-panel")?.before(panel);}
 panel.innerHTML='<div class="upload-heading"><div><span class="eyebrow">إضافة مباشرة</span><h2>إضافة سؤال اختيار من متعدد</h2><p>أضف سؤالاً إلى بنك المادة المسندة إليك.</p></div><span class="upload-icon">✍️</span></div><form id="manualQuestionForm" class="manual-question-form" onsubmit="saveManualMcq(event)"><label>المادة<select id="manualQuestionSubject" required>'+teacherSubjectOptions()+'</select></label><label>الوحدة / الدرس<input id="manualQuestionUnit" required placeholder="الوحدة الأولى / الدرس الأول"></label><label class="manual-question-full">نص السؤال<textarea id="manualQuestionText" rows="3" required></textarea></label><div class="manual-question-options"><label>الخيار الأول<input id="manualQuestionA" required></label><label>الخيار الثاني<input id="manualQuestionB" required></label><label>الخيار الثالث<input id="manualQuestionC" required></label><label>الخيار الرابع<input id="manualQuestionD" required></label></div><label>الإجابة الصحيحة<select id="manualQuestionAnswer" required><option value="">اختر الإجابة الصحيحة</option><option value="A">الخيار الأول</option><option value="B">الخيار الثاني</option><option value="C">الخيار الثالث</option><option value="D">الخيار الرابع</option></select></label><button class="primary-btn" type="submit">حفظ السؤال</button></form><div id="manualQuestionStatus" class="upload-status" aria-live="polite"></div>';
}
async function saveManualMcq(event){
 event.preventDefault();if(!currentProfile||!["teacher","admin"].includes(currentProfile.role))return;
 const subject=document.getElementById("manualQuestionSubject").value,subject_id=subjectIdByName[subject],unit=document.getElementById("manualQuestionUnit").value.trim(),question=document.getElementById("manualQuestionText").value.trim(),options={A:document.getElementById("manualQuestionA").value.trim(),B:document.getElementById("manualQuestionB").value.trim(),C:document.getElementById("manualQuestionC").value.trim(),D:document.getElementById("manualQuestionD").value.trim()},letter=document.getElementById("manualQuestionAnswer").value,status=document.getElementById("manualQuestionStatus");
 if(!subject_id||(currentProfile.role==="teacher"&&!teacherSubjectIds.includes(subject_id))){status.textContent="المادة غير مسندة إلى حسابك.";return;}
 if(!unit||!question||Object.values(options).some(x=>!x)||!options[letter]){status.textContent="أكمل جميع الحقول وحدد الإجابة الصحيحة.";return;}
 const parts=unit.split("/").map(x=>x.trim());
 const {error}=await supabaseClient.from("questions").insert({subject_id,created_by:currentProfile.id,unit_name:parts[0]||"",lesson_name:parts.slice(1).join(" / "),question_text:question,question_type:"mcq",options,correct_answer:options[letter],points:1});
 if(error){status.textContent="تعذر حفظ السؤال: "+error.message;return;}
 document.getElementById("manualQuestionForm").reset();status.textContent="تمت إضافة السؤال إلى بنك المادة.";await loadRemoteQuestionBank();toast("تم حفظ السؤال بنجاح.");
}
function renderQuestionBank(){
 const body=document.getElementById("questionBankBody");if(!body)return;
 const query=(document.getElementById("bankSearch")?.value||"").trim().toLowerCase();const subject=document.getElementById("bankSubjectFilter")?.value||"";
 const visible=remoteQuestionRows.map((q,index)=>({...q,_index:index})).filter(q=>(currentProfile?.role==="admin"||teacherSubjectIds.includes(q.subject_id))&&(!subject||q.subject===subject)&&(!query||[q.question_text,q.unit_lesson,q.unit_name,q.lesson_name,q.subject].join(" ").toLowerCase().includes(query)));
 document.getElementById("bankSummary").textContent="عدد الأسئلة: "+remoteQuestionRows.length+" | المعروض: "+visible.length;
 body.innerHTML=visible.map(q=>'<tr><td>'+(q._index+1)+'</td><td>'+qEscape(q.subject)+'</td><td>'+qEscape(q.unit_lesson||"—")+'</td><td>'+qEscape(q.question_text)+'</td><td>'+qEscape(q.correct_answer)+'</td><td><div class="bank-actions">'+((currentProfile?.role==="admin"||(currentProfile?.role==="teacher"&&teacherSubjectIds.includes(q.subject_id)))?'<button type="button" onclick="editBankQuestion('+q._index+')">تعديل</button><button type="button" class="delete-question" onclick="deleteBankQuestion('+q._index+')">حذف</button>':'<span class="tag">للقراءة فقط</span>')+'</div></td></tr>').join("");
 document.getElementById("bankEmpty").hidden=visible.length>0;
}
function editBankQuestion(index){
 const q=remoteQuestionRows[index];if(!q)return;if(currentProfile?.role==="teacher"&&!teacherSubjectIds.includes(q.subject_id)){toast("هذه المادة غير مسندة إلى حسابك.");return;}const o=q.options||{};
 let modal=document.getElementById("bankEditModal");if(!modal){modal=document.createElement("div");modal.id="bankEditModal";modal.className="bank-edit-overlay";document.body.appendChild(modal);}
 modal.innerHTML='<div class="bank-edit-dialog" role="dialog" aria-modal="true"><div class="bank-edit-head"><div><span class="eyebrow">تعديل السؤال</span><h2>تعديل بيانات السؤال كاملة</h2><p>عدّل السؤال والخيارات والإجابة في نموذج واحد.</p></div><button type="button" class="bank-edit-close" onclick="closeBankEditor()">×</button></div><form onsubmit="saveBankQuestion(event,'+index+')"><label>الوحدة / الدرس<input id="editBankUnit" value="'+qEscape(q.unit_lesson||"")+'" required></label><label>نص السؤال<textarea id="editBankQuestion" rows="3" required>'+qEscape(q.question_text)+'</textarea></label><div class="bank-edit-options"><label>الخيار 1<input id="editBankA" value="'+qEscape(o.A||"")+'" required></label><label>الخيار 2<input id="editBankB" value="'+qEscape(o.B||"")+'" required></label><label>الخيار 3<input id="editBankC" value="'+qEscape(o.C||"")+'" required></label><label>الخيار 4<input id="editBankD" value="'+qEscape(o.D||"")+'" required></label></div><label>الإجابة الصحيحة<input id="editBankAnswer" value="'+qEscape(q.correct_answer||"")+'" required></label><div class="bank-edit-actions"><button type="button" class="bank-edit-cancel" onclick="closeBankEditor()">إلغاء</button><button type="submit" class="primary-btn">حفظ التعديلات</button></div></form></div>';
 modal.classList.add("open");
}
function closeBankEditor(){document.getElementById("bankEditModal")?.classList.remove("open");}
async function saveBankQuestion(event,index){
 event.preventDefault();const q=remoteQuestionRows[index];if(!q)return;if(currentProfile?.role==="teacher"&&!teacherSubjectIds.includes(q.subject_id)){toast("هذه المادة غير مسندة إلى حسابك.");return;}const get=id=>document.getElementById(id)?.value.trim()||"";
 const question=get("editBankQuestion"),unit=get("editBankUnit"),options={A:get("editBankA"),B:get("editBankB"),C:get("editBankC"),D:get("editBankD")},answer=get("editBankAnswer");
 if(!question||!unit||Object.values(options).some(x=>!x)||!Object.values(options).some(x=>qNorm(x)===qNorm(answer))){toast("تحقق من تعبئة الحقول وأن الإجابة تطابق أحد الخيارات.");return;}
 const parts=unit.split("/").map(x=>x.trim());const {error}=await supabaseClient.from("questions").update({question_text:question,options,correct_answer:answer,unit_name:parts[0]||"",lesson_name:parts.slice(1).join(" / ")}).eq("id",q.id);
 if(error){toast("تعذر التحديث: "+error.message);return;}closeBankEditor();await loadRemoteQuestionBank();toast("تم تحديث السؤال المشترك.");
}
async function deleteBankQuestion(index){
 const q=remoteQuestionRows[index];if(!q)return;if(currentProfile?.role==="teacher"&&!teacherSubjectIds.includes(q.subject_id)){toast("هذه المادة غير مسندة إلى حسابك.");return;}if(!confirm("هل تريد حذف السؤال من بنك المدرسة المشترك؟"))return;
 const {error}=await supabaseClient.from("questions").delete().eq("id",q.id);if(error){toast("تعذر الحذف: "+error.message);return;}await loadRemoteQuestionBank();toast("تم حذف السؤال.");
}

let schoolNewsRows=[];
async function loadSchoolNews(){
 const track=document.getElementById("schoolNewsTrack");if(!track||!supabaseClient)return;
 const {data,error}=await supabaseClient.from("school_news").select("id,title,created_at").eq("is_active",true).order("created_at",{ascending:false}).limit(30);
 if(error){track.innerHTML="<span>مرحباً بكم في منصة مدرسة ذكور بيتونيا الثانوية</span>";return;}
 schoolNewsRows=data||[];
 const newsMarkup=schoolNewsRows.length?schoolNewsRows.map(n=>'<span class="news-ticker-item">'+qEscape(n.title)+'</span>').join('<span class="news-ticker-separator">✦</span>'):'<span class="news-ticker-item">لا توجد أخبار جديدة حالياً</span>';
 track.innerHTML=schoolNewsRows.length?newsMarkup+'<span class="news-ticker-separator">✦</span>'+newsMarkup:newsMarkup;
}
function renderAdminNewsPanel(){
 if(currentProfile?.role!=="admin")return;
 let panel=document.getElementById("adminNewsPanel");
 if(!panel){panel=document.createElement("section");panel.id="adminNewsPanel";panel.className="question-upload-panel admin-news-panel";document.querySelector("#teacher .page-heading")?.after(panel);}
 panel.innerHTML='<div class="upload-heading"><div><span class="eyebrow">إدارة أخبار المدرسة</span><h2>إضافة خبر جديد</h2><p>الأخبار المنشورة تظهر مباشرة في الشريط المتحرك على الموقع.</p></div><span class="upload-icon">📢</span></div><form id="adminNewsForm" onsubmit="saveSchoolNews(event)"><label>نص الخبر<input id="adminNewsTitle" maxlength="240" required placeholder="اكتب الخبر الذي سيظهر للطلبة والزوار"></label><label class="news-active-option"><input id="adminNewsActive" type="checkbox" checked> نشر الخبر مباشرة</label><button class="primary-btn" type="submit">إضافة الخبر إلى الشريط</button></form><div id="adminNewsStatus" class="upload-status" aria-live="polite"></div><h3>الأخبار المضافة</h3><div id="adminNewsList" class="admin-news-list">جارٍ تحميل الأخبار...</div>';
 loadAdminNews();
}
async function loadAdminNews(){
 if(currentProfile?.role!=="admin")return;
 const box=document.getElementById("adminNewsList");if(!box)return;
 const {data,error}=await supabaseClient.from("school_news").select("id,title,is_active,created_at").order("created_at",{ascending:false}).limit(100);
 if(error){box.textContent="تعذر تحميل الأخبار: "+error.message;return;}
 box.innerHTML=(data||[]).length?data.map(n=>'<div class="admin-news-row"><span>'+qEscape(n.title)+'</span><small>'+(n.is_active?"منشور":"موقوف")+'</small><button type="button" class="outline-btn" onclick="toggleSchoolNews(\''+n.id+'\','+(!n.is_active)+')">'+(n.is_active?"إيقاف":"نشر")+'</button><button type="button" class="delete-question" onclick="deleteSchoolNews(\''+n.id+'\')">حذف</button></div>').join(""):"لا توجد أخبار مضافة.";
}
async function saveSchoolNews(event){
 event.preventDefault();if(currentProfile?.role!=="admin")return;
 const title=document.getElementById("adminNewsTitle").value.trim(),is_active=document.getElementById("adminNewsActive").checked,status=document.getElementById("adminNewsStatus");
 if(!title)return;
 status.textContent="جارٍ حفظ الخبر...";
 const {error}=await supabaseClient.from("school_news").insert({title,is_active,created_by:currentProfile.id});
 if(error){status.textContent="تعذر حفظ الخبر: "+error.message;return;}
 document.getElementById("adminNewsTitle").value="";status.textContent="تمت إضافة الخبر.";
 await Promise.all([loadAdminNews(),loadSchoolNews()]);
}
async function toggleSchoolNews(id,value){
 if(currentProfile?.role!=="admin")return;
 const {error}=await supabaseClient.from("school_news").update({is_active:value}).eq("id",id);
 if(error){toast("تعذر تحديث الخبر: "+error.message);return;}
 await Promise.all([loadAdminNews(),loadSchoolNews()]);
}
async function deleteSchoolNews(id){
 if(currentProfile?.role!=="admin"||!confirm("هل تريد حذف هذا الخبر نهائياً؟"))return;
 const {error}=await supabaseClient.from("school_news").delete().eq("id",id);
 if(error){toast("تعذر حذف الخبر: "+error.message);return;}
 await Promise.all([loadAdminNews(),loadSchoolNews()]);
}


function teacherSubjectCheckboxes(selected=[]){
 const entries=Object.entries(subjectIdByName);
 if(!entries.length)return '<p class="local-warning">تعذر تحميل المواد. أعد تحميل الصفحة.</p>';
 return '<div class="teacher-subject-checks">'+entries.map(([name,id])=>'<label><input type="checkbox" name="teacher_subject_ids" value="'+qEscape(id)+'" '+(selected.includes(id)?'checked':'')+'> '+qEscape(name)+'</label>').join("")+'</div>';
}
function renderAdminUsersPanel(){
 if(currentProfile?.role!=="admin")return;
 let panel=document.getElementById("adminUsersPanel");
 if(!panel){panel=document.createElement("section");panel.id="adminUsersPanel";panel.className="question-upload-panel admin-users-panel";document.querySelector("#teacher .page-heading")?.after(panel);}
 panel.innerHTML='<div class="upload-heading"><div><span class="eyebrow">إدارة حسابات المعلمين</span><h2>إنشاء حساب معلم جديد</h2><p>اختر مادة واحدة أو أكثر. يمكن إسناد المادة نفسها لأكثر من معلم.</p></div><span class="upload-icon">👤</span></div><form id="adminTeacherForm" onsubmit="createTeacherAccount(event)" class="admin-teacher-form"><label>اسم المعلم<input id="newTeacherName" required maxlength="120" autocomplete="name" placeholder="الاسم الكامل للمعلم"></label><label>البريد الإلكتروني المعتمد<input id="newTeacherEmail" type="email" required maxlength="254" autocomplete="email" placeholder="teacher@example.com"></label><label>كلمة المرور الافتراضية المؤقتة<input id="newTeacherPassword" type="text" required minlength="8" autocomplete="off" placeholder="8 أحرف على الأقل"></label><div class="teacher-subject-assignment"><strong>المواد التي يدرّسها</strong>'+teacherSubjectCheckboxes()+'</div><button class="primary-btn" type="submit">إنشاء حساب المعلم</button></form><div id="adminTeacherStatus" class="upload-status" aria-live="polite"></div><div class="teacher-assignments-manager"><h3>المعلمون والمواد المسندة إليهم</h3><div id="teacherAssignmentsList">جارٍ تحميل المعلمين...</div></div><p class="local-warning">يمكن للمعلم تدريس عدة مواد، ويمكن إسناد المادة نفسها لعدة معلمين.</p>';
 loadAdminTeacherAssignments();
}
async function createTeacherAccount(event){
 event.preventDefault();
 if(currentProfile?.role!=="admin"){toast("إنشاء الحسابات متاح للمدير فقط.");return;}
 const name=document.getElementById("newTeacherName").value.trim(),email=document.getElementById("newTeacherEmail").value.trim().toLowerCase(),password=document.getElementById("newTeacherPassword").value,status=document.getElementById("adminTeacherStatus"),button=event.currentTarget.querySelector('button[type="submit"]');
 const subject_ids=Array.from(event.currentTarget.querySelectorAll('input[name="teacher_subject_ids"]:checked')).map(x=>x.value);
 if(password.length<8){status.textContent="كلمة المرور المؤقتة يجب أن تتكون من 8 أحرف على الأقل.";return;}
 if(!subject_ids.length){status.textContent="اختر مادة واحدة على الأقل للمعلم.";return;}
 button.disabled=true;status.textContent="جارٍ إنشاء الحساب وإسناد المواد...";
 try{
  const {data,error}=await supabaseClient.functions.invoke("create-teacher-user",{body:{email,password,full_name:name,subject_ids}});
  if(error)throw error;if(data?.error)throw new Error(data.error);
  status.textContent="تم إنشاء حساب المعلم وإسناد "+subject_ids.length+" مادة بنجاح. البريد: "+email+" — يجب تغيير كلمة المرور عند أول دخول.";
  document.getElementById("adminTeacherForm").reset();await loadAdminTeacherAssignments();await loadPublicTeacherNames();toast("تم إنشاء حساب المعلم وإسناد مواده.");
 }catch(err){status.textContent="تعذر إنشاء الحساب: "+(err.message||"خطأ غير معروف");}
 finally{button.disabled=false;}
}
async function loadAdminTeacherAssignments(){
 const box=document.getElementById("teacherAssignmentsList");if(!box||currentProfile?.role!=="admin")return;
 box.textContent="جارٍ تحميل المعلمين...";
 try{
  const [{data:teachers,error:teacherError},{data:links,error:linkError}]=await Promise.all([
   supabaseClient.from("profiles").select("id,full_name,email").eq("role","teacher").order("full_name"),
   supabaseClient.from("teacher_subjects").select("teacher_id,subject_id,subjects(name)")
  ]);
  if(teacherError)throw teacherError;if(linkError)throw linkError;
  if(!teachers?.length){box.textContent="لا توجد حسابات معلمين حتى الآن.";return;}
  box.innerHTML=teachers.map(t=>{
   const selected=(links||[]).filter(x=>x.teacher_id===t.id).map(x=>x.subject_id);
    return '<details class="teacher-assignment-details"><summary><span class="teacher-summary-name">'+qEscape(t.full_name||"معلم دون اسم")+'</span><span class="teacher-summary-hint">عرض البيانات والمواد</span></summary><form class="teacher-assignment-row" data-teacher-id="'+qEscape(t.id)+'" onsubmit="saveTeacherProfile(event,this.dataset.teacherId)"><label>اسم المعلم<input name="teacher_full_name" value="'+qEscape(t.full_name||"")+'" maxlength="120" required></label><label>البريد الإلكتروني<input name="teacher_email" type="email" value="'+qEscape(t.email||"")+'" maxlength="254" required></label><label>كلمة مرور جديدة (اختياري)<input name="teacher_password" type="password" minlength="8" autocomplete="new-password" placeholder="اتركه فارغاً دون تغيير"></label><div class="teacher-subject-assignment"><strong>المواد التي يدرّسها</strong>'+teacherSubjectCheckboxes(selected)+'</div><button class="primary-btn" type="submit">حفظ بيانات المعلم</button></form></details>';
  }).join("");
 }catch(err){box.textContent="تعذر تحميل إسنادات المعلمين: "+(err.message||"خطأ غير معروف");}
}
async function saveTeacherProfile(event,teacherId){
 event.preventDefault();if(currentProfile?.role!=="admin")return;
 const form=event.currentTarget,button=form.querySelector('button[type="submit"]');
 const full_name=form.querySelector('[name="teacher_full_name"]').value.trim(),email=form.querySelector('[name="teacher_email"]').value.trim().toLowerCase(),password=form.querySelector('[name="teacher_password"]').value;
 const subject_ids=Array.from(form.querySelectorAll('input[name="teacher_subject_ids"]:checked')).map(x=>x.value);
 if(!full_name||!email||!subject_ids.length){toast("أدخل الاسم والبريد واختر مادة واحدة على الأقل.");return;}
 if(password&&password.length<8){toast("كلمة المرور يجب أن تكون 8 أحرف على الأقل.");return;}
 button.disabled=true;
 try{
  const {data,error}=await supabaseClient.functions.invoke("create-teacher-user",{body:{action:"update_teacher",teacher_id:teacherId,full_name,email,password,subject_ids}});
  if(error)throw error;if(data?.error)throw new Error(data.error);
  toast(password?"تم تحديث بيانات المعلم وكلمة المرور والمواد.":"تم تحديث بيانات المعلم والمواد.");
  await loadAdminTeacherAssignments();await loadPublicTeacherNames();
 }catch(err){let detail=err?.message||"خطأ غير معروف";try{const response=err?.context;if(response){let payload;try{payload=await response.clone().json();}catch{payload={error:await response.clone().text()};}detail=payload?.error||payload?.message||payload?.msg||JSON.stringify(payload)||detail;}}catch{}console.error("Teacher update failed:",err);toast("تعذر تحديث بيانات المعلم: "+detail);}
 finally{button.disabled=false;}
}
async function saveTeacherAssignments(event,teacherId){
 event.preventDefault();if(currentProfile?.role!=="admin")return;
 const form=event.currentTarget,subject_ids=Array.from(form.querySelectorAll('input[name="teacher_subject_ids"]:checked')).map(x=>x.value),button=form.querySelector('button[type="submit"]');
 if(!subject_ids.length){toast("يجب إسناد مادة واحدة على الأقل للمعلم.");return;}
 button.disabled=true;
 try{
  const {data,error}=await supabaseClient.functions.invoke("create-teacher-user",{body:{action:"assign_subjects",teacher_id:teacherId,subject_ids}});
  if(error)throw error;if(data?.error)throw new Error(data.error);
  toast("تم تحديث مواد المعلم بنجاح.");await loadAdminTeacherAssignments();await loadPublicTeacherNames();
 }catch(err){toast("تعذر حفظ المواد: "+(err.message||"خطأ غير معروف"));}
 finally{button.disabled=false;}
}
function openPasswordChange(required=false){
 let modal=document.getElementById("passwordChangeModal");
 if(!modal){modal=document.createElement("div");modal.id="passwordChangeModal";modal.className="modal-backdrop password-change-backdrop";modal.innerHTML='<div class="modal"><div class="modal-symbol">🔐</div><span class="eyebrow">حماية الحساب</span><h2>تغيير كلمة المرور</h2><p id="passwordChangeDescription"></p><form id="passwordChangeForm" onsubmit="saveNewPassword(event)"><label>كلمة المرور الجديدة<input id="newAccountPassword" type="password" minlength="8" autocomplete="new-password" required></label><label>تأكيد كلمة المرور<input id="confirmAccountPassword" type="password" minlength="8" autocomplete="new-password" required></label><button class="primary-btn full" type="submit">حفظ كلمة المرور</button></form><button type="button" class="outline-btn password-logout-btn" onclick="signOut()">تسجيل الخروج</button></div>';document.body.appendChild(modal);}
 modal.dataset.required=required?"true":"false";document.getElementById("passwordChangeDescription").textContent=required?"لأمان حسابك، يجب تعيين كلمة مرور جديدة قبل متابعة استخدام المنصة.":"أدخل كلمة مرور جديدة لإكمال استعادة حسابك.";modal.classList.add("open");
}
async function saveNewPassword(event){
 event.preventDefault();const p=document.getElementById("newAccountPassword").value,cp=document.getElementById("confirmAccountPassword").value,button=event.currentTarget.querySelector("button");
 if(p.length<8){toast("كلمة المرور يجب أن تكون 8 أحرف على الأقل.");return;}if(p!==cp){toast("كلمتا المرور غير متطابقتين.");return;}
 button.disabled=true;
 try{const {error}=await supabaseClient.auth.updateUser({password:p});if(error)throw error;
  const {error:completeError}=await supabaseClient.rpc("complete_password_change");if(completeError)throw completeError;
  if(!currentProfile){const {data:{user}}=await supabaseClient.auth.getUser();if(user){const {data:profile}=await supabaseClient.from("profiles").select("id,full_name,role,branch,must_change_password").eq("id",user.id).maybeSingle();if(profile)currentProfile=profile;}}
  if(currentProfile)currentProfile.must_change_password=false;
  document.getElementById("passwordChangeModal").classList.remove("open");document.getElementById("passwordChangeForm").reset();toast("تم تحديث كلمة المرور بنجاح.");
  if(currentProfile)await enterAuthenticatedPortal(currentProfile);else window.location.replace(window.location.pathname);
 }catch(err){toast("تعذر تحديث كلمة المرور: "+err.message);}finally{button.disabled=false;}
}
async function enterAuthenticatedPortal(profile){if(profile.role==="student"){showView("student");if(typeof window.loadPublicExamSubjects==="function")await window.loadPublicExamSubjects();}else{await loadRemoteSubjects();await loadRemoteQuestionBank();setQuestionAccess("مرحباً "+profile.full_name+"، المواد المسندة إليك: "+Object.keys(subjectIdByName).join("، "));showView("teacher");renderManualQuestionPanel();renderTeacherWorkspace();}}
async function sendPasswordReset(){
 const email=document.querySelector('#loginModal input[autocomplete="username"]')?.value.trim().toLowerCase();
 if(!email){toast("أدخل بريدك الإلكتروني أولاً ثم اضغط استرجاع كلمة المرور.");return;}
 try{const {error}=await supabaseClient.auth.resetPasswordForEmail(email,{redirectTo:"https://said1991jaradat-ux.github.io/beitunia-school-portal/"});if(error)throw error;toast("إذا كان البريد مسجلاً، ستصلك رسالة لاسترجاع كلمة المرور.");}
 catch(err){toast("تعذر إرسال رسالة الاسترجاع: "+err.message);}
}

function setQuestionAccess(message){
 const allowed=!!currentProfile&&["teacher","admin"].includes(currentProfile.role);
 let identity=document.getElementById("teacherSignedInAs");
 if(allowed){if(!identity){identity=document.createElement("div");identity.id="teacherSignedInAs";identity.className="teacher-signed-in-as";identity.style.cssText="display:inline-flex;align-items:center;gap:8px;margin:10px 0;padding:10px 14px;border:1px solid rgba(20,140,130,.25);border-radius:12px;background:rgba(20,140,130,.08);font-weight:700;color:var(--text,#18333a)";document.querySelector("#teacher .page-heading")?.prepend(identity);}identity.textContent="الحساب المسجّل حالياً: "+(currentProfile.full_name||"المعلم")+(currentUserEmail?" — "+currentUserEmail:"");}
 else identity?.remove();
 ["question-upload-panel","question-bank-panel"].forEach(cls=>{const el=document.querySelector("#teacher ."+cls);if(el)el.style.display=allowed?"":"none";});
 if(currentProfile?.role==="admin"){renderAdminNewsPanel();renderAdminUsersPanel();}else{document.getElementById("adminNewsPanel")?.remove();document.getElementById("adminUsersPanel")?.remove();}
 const features=document.querySelector(".teacher-features");if(features)features.style.display=allowed?"":"none";
 const p=document.querySelector("#teacher .page-heading p");if(p)p.textContent=message||(allowed?"تم تسجيل الدخول إلى بنك الأسئلة المشترك.":"يلزم تسجيل الدخول بحساب معلم أو مدير للوصول إلى بنك الأسئلة.");
 let action=document.getElementById("teacherLoginAction");
 if(!allowed){if(!action){action=document.createElement("button");action.id="teacherLoginAction";action.className="primary-btn";action.textContent="تسجيل دخول المعلم";action.onclick=()=>openLogin("teacher");p?.parentElement.appendChild(action);}}
 else if(action)action.remove();
 let signout=document.getElementById("teacherSignOut");
 if(allowed){if(!signout){signout=document.createElement("button");signout.id="teacherSignOut";signout.className="outline-btn";signout.textContent="تسجيل الخروج";signout.onclick=signOut;document.querySelector("#teacher .page-heading")?.appendChild(signout);}}
 else if(signout)signout.remove();
}
async function loadRemoteSubjects(){const {data:all,error}=await supabaseClient.from("subjects").select("id,name").order("name");if(error)throw error;let allowed=all||[];if(currentProfile?.role==="teacher"){const {data:links,error:le}=await supabaseClient.from("teacher_subjects").select("subject_id").eq("teacher_id",currentProfile.id);if(le)throw le;teacherSubjectIds=(links||[]).map(x=>String(x.subject_id));const assigned=new Set(teacherSubjectIds);allowed=allowed.filter(s=>assigned.has(String(s.id)));}else teacherSubjectIds=allowed.map(s=>String(s.id));subjectIdByName=Object.fromEntries(allowed.map(s=>[s.name,String(s.id)]));syncTeacherSubjectControls();}
function teacherSubjectOptions(empty=true){return (empty?'<option value="">اختر المادة</option>':"")+Object.keys(subjectIdByName).map(n=>'<option value="'+qEscape(n)+'">'+qEscape(n)+'</option>').join("");}
function syncTeacherSubjectControls(){const s=document.getElementById("questionSubject"),f=document.getElementById("bankSubjectFilter"),e=document.getElementById("examSubject");if(s)s.innerHTML=teacherSubjectOptions();if(f)f.innerHTML='<option value="">جميع موادي</option>'+teacherSubjectOptions(false);if(e){e.innerHTML=teacherSubjectOptions();renderExamQuestionChoices();}}
function remoteToLocal(q){const options=q.options||{};const answer=typeof q.correct_answer==="string"?q.correct_answer:(q.correct_answer?.text??q.correct_answer??"");return{...q,subject:q.subjects?.name||"",unit_lesson:[q.unit_name,q.lesson_name].filter(Boolean).join(" / "),correct_answer:answer,options};}
async function loadRemoteQuestionBank(){const pageSize=1000;let allRows=[];for(let from=0;;from+=pageSize){const {data,error}=await supabaseClient.from("questions").select("id,subject_id,created_by,unit_name,lesson_name,question_text,question_type,options,correct_answer,points,explanation,created_at,subjects(name)").order("created_at",{ascending:false}).range(from,from+pageSize-1);if(error)throw error;const page=data||[];allRows.push(...page);if(page.length<pageSize)break;}remoteQuestionRows=allRows.map(remoteToLocal);renderQuestionBank();await refreshSavedQuestionCount();}
async function demoLogin(event){
 event.preventDefault();
 if(!supabaseClient){toast("تعذر تحميل الاتصال بقاعدة البيانات. حدّث الصفحة.");return;}
 const form=event.currentTarget,email=form.querySelector('input[autocomplete="username"]')?.value.trim(),password=form.querySelector('input[type="password"]')?.value,button=form.querySelector('button[type="submit"]');
 if(!email||!password){toast("أدخل البريد الإلكتروني وكلمة المرور.");return;}button.disabled=true;
 try{
  const {data,error}=await supabaseClient.auth.signInWithPassword({email,password});if(error)throw error;
  const {data:profile,error:profileError}=await supabaseClient.from("profiles").select("id,full_name,role,branch,must_change_password").eq("id",data.user.id).single();if(profileError)throw new Error("تم تسجيل الدخول لكن تعذر العثور على ملف الصلاحيات في profiles.");
  if(loginRole==="teacher"&&!["teacher","admin"].includes(profile.role))throw new Error("هذا الحساب غير مخوّل بدخول بوابة المعلم.");
  if(loginRole==="student"&&profile.role!=="student")throw new Error("استخدم بوابة المعلم لهذا الحساب.");
  currentProfile=profile;currentUserEmail=data.user.email||email;closeLogin();if(profile.must_change_password){openPasswordChange(true);return;}await enterAuthenticatedPortal(profile);toast("تم تسجيل الدخول بنجاح.");
 }catch(err){toast(err.message||"تعذر تسجيل الدخول.");}finally{button.disabled=false;}
}
async function signOut(){try{await supabaseClient.auth.signOut();}catch(err){toast("تعذر تسجيل الخروج: "+(err.message||""));return;}currentProfile=null;currentUserEmail="";teacherSubjectIds=[];subjectIdByName={};remoteQuestionRows=[];window.location.replace(window.location.pathname+"?student=1&refresh=16");}
async function restoreAuthSession(){
 if(!supabaseClient){setQuestionAccess("تعذر تحميل مكتبة الاتصال بقاعدة البيانات.");return;}
 supabaseClient.auth.onAuthStateChange((event)=>{if(event==="PASSWORD_RECOVERY"){openPasswordChange(false);}if(event==="SIGNED_OUT"){currentProfile=null;remoteQuestionRows=[];setQuestionAccess();refreshSavedQuestionCount();renderQuestionBank();}});
 const {data:{session}}=await supabaseClient.auth.getSession();
 if(session){const {data:profile}=await supabaseClient.from("profiles").select("id,full_name,role,branch,must_change_password").eq("id",session.user.id).maybeSingle();if(profile){currentProfile=profile;currentUserEmail=session.user.email||"";try{if(profile.must_change_password){openPasswordChange(true);}else if(["teacher","admin"].includes(profile.role)){await loadRemoteSubjects();await loadRemoteQuestionBank();setQuestionAccess("مرحباً "+profile.full_name+"، المواد المسندة إليك: "+Object.keys(subjectIdByName).join("، "));renderManualQuestionPanel();renderTeacherWorkspace();}else if(profile.role==="student"){showView("student");if(typeof window.loadPublicExamSubjects==="function")await window.loadPublicExamSubjects();}}catch(err){toast("تعذر تحميل البيانات: "+err.message);}}}
 setQuestionAccess();refreshSavedQuestionCount();renderQuestionBank();
}

let studentExamRows=[];
let activeExam=null;
let examTimer=null;
function renderExamBuilder(){
 if(!currentProfile||!["teacher","admin"].includes(currentProfile.role))return;
 let panel=document.getElementById("exam-builder-panel");
 if(!panel){panel=document.createElement("section");panel.id="exam-builder-panel";panel.className="question-upload-panel";document.querySelector("#teacher .question-bank-panel")?.after(panel);}
 panel.innerHTML=`
 <div class="upload-heading"><div><span class="eyebrow">الاختبارات الإلكترونية</span><h2>إنشاء امتحان جديد</h2><p>اختر المادة والأسئلة وحدد مدة الامتحان، ثم انشره للطلبة.</p></div><span class="upload-icon">📝</span></div>
 <div class="bank-filters"><label>عنوان الامتحان<input id="examTitle" placeholder="مثلاً: امتحان الوحدة الأولى"></label><label>المادة<select id="examSubject" onchange="renderExamQuestionChoices()"><option value="">اختر المادة</option>${materials.map(m=>'<option>'+qEscape(m.name)+'</option>').join("")}</select></label><label>المدة بالدقائق<input id="examDuration" type="number" min="1" max="240" value="30"></label></div>
 <label style="display:block;margin:12px 0">تعليمات الامتحان<textarea id="examInstructions" rows="2" placeholder="اقرأ الأسئلة جيداً ثم اختر الإجابة الصحيحة."></textarea></label>
 <div class="bank-filters"><label><input id="examShuffle" type="checkbox" checked> ترتيب عشوائي للأسئلة</label><label><input id="examShowResult" type="checkbox" checked> إظهار العلامة فور التسليم</label><label><input id="examPublish" type="checkbox" checked> نشر الامتحان مباشرة</label></div>
 <h3>اختر الأسئلة التي ستدخل في الامتحان</h3><div id="examQuestionChoices" class="exam-question-choices">اختر المادة لعرض أسئلتها.</div>
 <div class="upload-controls"><button type="button" class="primary-btn" onclick="createExam()">إنشاء الامتحان وحفظه</button></div>
 <div id="examCreateStatus" class="upload-status" aria-live="polite"></div>
 <hr><h3>الامتحانات التي أنشأتها</h3><div id="teacherExamList" class="exam-list">جارٍ التحميل...</div>`;
 loadTeacherExams();
}
function renderExamQuestionChoices(){
 const subject=document.getElementById("examSubject")?.value;
 const rows=remoteQuestionRows.filter(q=>q.subject===subject&&q.question_type==="mcq");
 const box=document.getElementById("examQuestionChoices");if(!box)return;
 box.innerHTML=rows.length?rows.map(q=>'<label class="exam-question-choice"><input type="checkbox" value="'+q.id+'"><span>'+qEscape(q.question_text)+'</span></label>').join(""):"لا توجد أسئلة اختيار من متعدد لهذه المادة. أضف أسئلة أولاً.";
}
async function createExam(){
 const title=document.getElementById("examTitle")?.value.trim(),subject=document.getElementById("examSubject")?.value,duration=Number(document.getElementById("examDuration")?.value),ids=[...document.querySelectorAll("#examQuestionChoices input:checked")].map(x=>x.value),status=document.getElementById("examCreateStatus");
 try{
  if(!title||!subject||!Number.isInteger(duration)||duration<1||duration>240||!ids.length)throw new Error("أدخل العنوان والمادة والمدة واختر سؤالاً واحداً على الأقل.");
  const subject_id=subjectIdByName[subject];if(!subject_id)throw new Error("تعذر تحديد المادة.");
  status.textContent="جارٍ حفظ الامتحان...";
  const {data:exam,error}=await supabaseClient.from("exams").insert({subject_id,created_by:currentProfile.id,title,instructions:document.getElementById("examInstructions").value.trim(),duration_minutes:duration,shuffle_questions:document.getElementById("examShuffle").checked,show_result_immediately:document.getElementById("examShowResult").checked,is_published:document.getElementById("examPublish").checked}).select("id").single();
  if(error)throw error;
  const links=ids.map((id,i)=>({exam_id:exam.id,question_id:id,question_order:i+1}));
  const {error:linkError}=await supabaseClient.from("exam_questions").insert(links);if(linkError){await supabaseClient.from("exams").delete().eq("id",exam.id);throw linkError;}
  status.textContent="تم إنشاء الامتحان وربط "+ids.length+" سؤالاً بنجاح.";document.getElementById("examTitle").value="";await loadTeacherExams();toast("تم إنشاء الامتحان.");
 }catch(err){status.textContent="تعذر إنشاء الامتحان: "+err.message;}
}
async function loadTeacherExams(){
 const box=document.getElementById("teacherExamList");if(!box||!currentProfile)return;
 const {data,error}=await supabaseClient.from("exams").select("id,title,duration_minutes,is_published,created_at,subjects(name),exam_questions(count)").order("created_at",{ascending:false});
 if(error){box.textContent="تعذر تحميل الامتحانات: "+error.message;return;}
 box.innerHTML=(data||[]).length?(data||[]).map(e=>'<div class="exam-list-item"><strong>'+qEscape(e.title)+'</strong><span>'+qEscape(e.subjects?.name||"")+' • '+e.duration_minutes+' دقيقة • '+(e.exam_questions?.[0]?.count||0)+' سؤال</span><span class="tag">'+(e.is_published?"منشور":"مسودة")+'</span><button type="button" class="outline-btn" onclick="toggleExamPublish(\''+e.id+'\','+(!e.is_published)+')">'+(e.is_published?"إيقاف النشر":"نشر")+'</button></div>').join(""):"لا توجد امتحانات حتى الآن.";
}
async function toggleExamPublish(id,value){const {error}=await supabaseClient.from("exams").update({is_published:value}).eq("id",id);if(error){toast("تعذر تحديث حالة الامتحان: "+error.message);return;}loadTeacherExams();}
async function loadStudentExams(){
 const box=document.querySelector("#student .student-exams-panel");if(!box)return;
 box.innerHTML='<h2>الامتحانات المتاحة</h2><p>جارٍ تحميل الامتحانات...</p>';
 const {data,error}=await supabaseClient.rpc("student_available_exams");
 if(error){box.innerHTML='<h2>الامتحانات المتاحة</h2><p class="upload-status error">'+qEscape(error.message)+'</p>';return;}
 studentExamRows=Array.isArray(data)?data:[];
 box.innerHTML='<h2>الامتحانات المتاحة</h2>'+(studentExamRows.length?studentExamRows.map(e=>'<article class="exam-student-card"><h3>'+qEscape(e.title)+'</h3><p>'+qEscape(e.subject_name)+' • '+e.duration_minutes+' دقيقة • '+e.question_count+' سؤال</p><p>'+qEscape(e.instructions||"")+'</p><button class="primary-btn" type="button" onclick="startStudentExam(\''+e.id+'\')">'+(e.attempt_status==="in_progress"?"متابعة الامتحان":e.attempt_status?"تم التسليم":"ابدأ الامتحان")+'</button></article>').join(""):"لا توجد امتحانات منشورة ومتاحة حالياً.");
}
async function startStudentExam(id){
 try{
  const {data,error}=await supabaseClient.rpc("student_start_exam",{p_exam_id:id});if(error)throw error;
  activeExam=data;renderActiveExam();showView("student");startExamClock();
 }catch(err){toast(err.message||"تعذر بدء الامتحان.");}
}
function renderActiveExam(){
 const box=document.querySelector("#student .student-exams-panel");if(!box||!activeExam)return;
 box.innerHTML='<div class="exam-running-head"><h2>'+qEscape(activeExam.title)+'</h2><strong id="examCountdown"></strong></div><p>'+qEscape(activeExam.instructions||"")+'</p><form id="activeExamForm" onsubmit="submitStudentExam(event)">'+(activeExam.questions||[]).map((q,i)=>'<fieldset class="exam-student-question"><legend>'+(i+1)+'. '+qEscape(q.question_text)+' ('+q.points+' علامة)</legend>'+Object.entries(q.options||{}).map(([k,v])=>'<label><input type="radio" name="'+q.id+'" value="'+qEscape(v)+'"> '+qEscape(v)+'</label>').join("")+'</fieldset>').join("")+'<button class="primary-btn" type="submit">تسليم الامتحان</button></form>';
}
function startExamClock(){
 if(examTimer)clearInterval(examTimer);
 const started=Date.parse(activeExam.started_at),duration=activeExam.duration_minutes*60000;
 const tick=()=>{const left=Math.max(0,duration-(Date.now()-started));const el=document.getElementById("examCountdown");if(el)el.textContent="الوقت المتبقي: "+Math.floor(left/60000)+":"+String(Math.floor(left/1000)%60).padStart(2,"0");if(left<=0){clearInterval(examTimer);submitStudentExam(null,true);}};
 tick();examTimer=setInterval(tick,1000);
}
async function submitStudentExam(event,automatic=false){
 if(event)event.preventDefault();if(!activeExam)return;
 const answers={};(activeExam.questions||[]).forEach(q=>{const chosen=document.querySelector('input[name="'+q.id+'"]:checked');if(chosen)answers[q.id]=chosen.value;});
 const submit=document.querySelector("#activeExamForm button[type=submit]");if(submit)submit.disabled=true;
 try{
  const {data,error}=await supabaseClient.rpc("student_submit_exam",{p_attempt_id:activeExam.attempt_id,p_answers:answers});if(error)throw error;
  if(examTimer)clearInterval(examTimer);activeExam=null;
  const box=document.querySelector("#student .student-exams-panel");
  box.innerHTML='<div class="locked-panel"><h2>تم تسليم الامتحان بنجاح</h2><p>'+(automatic?"انتهى الوقت وتم تسليم إجاباتك تلقائياً.":qEscape(data.message||"تم استلام إجاباتك."))+'</p>'+(data.show_result?'<h3>علامتك: '+data.score+' من '+data.total+'</h3>':"")+'<button class="primary-btn" onclick="loadStudentExams()">العودة إلى الامتحانات</button></div>';
 }catch(err){if(submit)submit.disabled=false;toast("تعذر تسليم الامتحان: "+err.message);}
}


function scrollToTeacherSection(id){
  const target=document.getElementById(id);
  if(target){target.scrollIntoView({behavior:"smooth",block:"start"});target.classList.add("teacher-section-focus");setTimeout(()=>target.classList.remove("teacher-section-focus"),1100);}
}
function renderTeacherWorkspace(){
 if(!currentProfile||!["teacher","admin"].includes(currentProfile.role))return;
 let mp=document.getElementById("teacherMaterialsPanel");
 if(!mp){mp=document.createElement("section");mp.id="teacherMaterialsPanel";mp.className="question-upload-panel";document.querySelector("#teacher .teacher-features")?.after(mp);}
 mp.innerHTML='<div class="upload-heading"><div><span class="eyebrow">إدارة المحتوى التعليمي</span><h2>موادي والدروس والملفات</h2><p>أضف درساً نصياً أو ملفاً أو فيديو لمادة مسندة إليك.</p></div><span class="upload-icon">📚</span></div>'+
 '<form id="teacherMaterialForm" class="manual-question-form" onsubmit="saveTeacherMaterial(event)">'+
 '<label>المادة<select id="teacherMaterialSubject" required><option value="">اختر المادة</option>'+Object.entries(subjectIdByName).map(([name,id])=>'<option value="'+qEscape(id)+'">'+qEscape(name)+'</option>').join("")+'</select></label>'+
 '<label>نوع المحتوى<select id="teacherMaterialType"><option value="lesson">درس نصي</option><option value="pdf">ملف / كتاب</option><option value="video">فيديو</option><option value="link">رابط خارجي</option></select></label>'+
 '<label>عنوان المحتوى<input id="teacherMaterialTitle" maxlength="180" required></label><label>الوحدة<input id="teacherMaterialUnit" maxlength="120"></label><label>الدرس<input id="teacherMaterialLesson" maxlength="120"></label>'+
 '<label class="manual-question-full">وصف مختصر<textarea id="teacherMaterialDescription" rows="2"></textarea></label>'+
 '<label class="manual-question-full">محتوى الدرس النصي<textarea id="teacherMaterialContent" rows="5" placeholder="اكتب شرح الدرس هنا"></textarea></label>'+
 '<label>رابط الفيديو أو المصدر (اختياري)<input id="teacherMaterialUrl" type="url" placeholder="https://..."></label>'+
 '<label>رفع ملف PDF أو فيديو أو صورة أو Word<input id="teacherMaterialFile" type="file" accept=".pdf,.mp4,.webm,.jpg,.jpeg,.png,.doc,.docx"></label>'+
 '<label><input id="teacherMaterialPublished" type="checkbox" checked> إظهار المحتوى للطلبة عند الحفظ</label>'+
 '<div class="bank-actions"><button class="primary-btn" type="submit">حفظ المحتوى</button><button class="outline-btn" type="button" onclick="resetTeacherMaterialForm()">إلغاء التعديل</button></div></form>'+
 '<div id="teacherMaterialStatus" class="upload-status" aria-live="polite"></div><h3>المحتوى المضاف لموادك</h3><div id="teacherMaterialsList">جارٍ تحميل المحتوى...</div>';
 let pp=document.getElementById("teacherProfilePanel");
 if(!pp){pp=document.createElement("section");pp.id="teacherProfilePanel";pp.className="question-upload-panel";mp.after(pp);}
 pp.innerHTML='<div class="upload-heading"><div><span class="eyebrow">إعدادات الحساب</span><h2>ملفي الشخصي</h2><p>يمكنك تحديث اسم العرض وتغيير كلمة المرور. تعديل البريد الإلكتروني من المدير.</p></div><span class="upload-icon">👤</span></div>'+
 '<form id="teacherOwnProfileForm" onsubmit="saveTeacherOwnProfile(event)"><label>الاسم الكامل<input id="teacherOwnFullName" maxlength="120" required value="'+qEscape(currentProfile.full_name||"")+'"></label>'+
 '<label>البريد الإلكتروني<input type="email" readonly value="'+qEscape(currentUserEmail||"")+'"></label><button class="primary-btn" type="submit">حفظ الاسم</button><button class="outline-btn" type="button" onclick="openPasswordChange(false)">تغيير كلمة المرور</button></form><div id="teacherOwnProfileStatus" class="upload-status" aria-live="polite"></div>';
 loadTeacherMaterials();
}
function resetTeacherMaterialForm(){
 const form=document.getElementById("teacherMaterialForm");if(!form)return;form.reset();delete form.dataset.materialId;
 const status=document.getElementById("teacherMaterialStatus");if(status)status.textContent="";
 const button=form.querySelector('button[type="submit"]');if(button)button.textContent="حفظ المحتوى";
}
async function loadTeacherMaterials(){
 const box=document.getElementById("teacherMaterialsList");if(!box||!currentProfile)return;box.textContent="جارٍ تحميل المحتوى...";
 try{
  const {data,error}=await supabaseClient.from("materials").select("id,subject_id,title,description,unit_name,lesson_name,content_text,file_path,external_url,material_type,is_published,created_at,subjects(name)").order("created_at",{ascending:false});
  if(error)throw error;teacherMaterialRows=data||[];
  if(!teacherMaterialRows.length){box.innerHTML='<p class="upload-status">لا يوجد محتوى مضاف لموادك حتى الآن.</p>';return;}
  box.innerHTML=teacherMaterialRows.map(m=>{const kind=({lesson:"درس نصي",pdf:"ملف",video:"فيديو",link:"رابط"})[m.material_type]||"محتوى";
   return '<article class="exam-list-item"><div><strong>'+qEscape(m.title)+'</strong><span>'+qEscape(m.subjects?.name||"")+' • '+qEscape([m.unit_name,m.lesson_name].filter(Boolean).join(" / ")||"دون تصنيف")+' • '+kind+' • '+(m.is_published?"منشور للطلبة":"مسودة")+'</span></div><div class="bank-actions"><button type="button" class="outline-btn" onclick="openTeacherMaterial(\''+m.id+'\')">تعديل</button><button type="button" class="delete-question" onclick="deleteTeacherMaterial(\''+m.id+'\')">حذف</button></div></article>';
  }).join("");
 }catch(err){box.innerHTML='<p class="upload-status error">تعذر تحميل المحتوى: '+qEscape(err.message)+'</p>';}
}
function openTeacherMaterial(id){
 const m=teacherMaterialRows.find(x=>x.id===id),form=document.getElementById("teacherMaterialForm");if(!m||!form)return;form.dataset.materialId=id;
 document.getElementById("teacherMaterialSubject").value=m.subject_id;document.getElementById("teacherMaterialType").value=m.material_type||"lesson";
 document.getElementById("teacherMaterialTitle").value=m.title||"";document.getElementById("teacherMaterialUnit").value=m.unit_name||"";document.getElementById("teacherMaterialLesson").value=m.lesson_name||"";
 document.getElementById("teacherMaterialDescription").value=m.description||"";document.getElementById("teacherMaterialContent").value=m.content_text||"";
 document.getElementById("teacherMaterialUrl").value=m.external_url||"";document.getElementById("teacherMaterialPublished").checked=!!m.is_published;
 form.querySelector('button[type="submit"]').textContent="حفظ التعديلات";form.scrollIntoView({behavior:"smooth",block:"center"});
}
async function saveTeacherMaterial(event){
 event.preventDefault();if(!currentProfile||!["teacher","admin"].includes(currentProfile.role))return;
 const form=event.currentTarget,button=form.querySelector('button[type="submit"]'),status=document.getElementById("teacherMaterialStatus"),subject_id=document.getElementById("teacherMaterialSubject").value;
 if(!subject_id){status.textContent="اختر المادة أولاً.";return;}if(currentProfile.role==="teacher"){const {data:links,error:linksError}=await supabaseClient.from("teacher_subjects").select("subject_id").eq("teacher_id",currentProfile.id);if(linksError){status.textContent="تعذر التحقق من المواد المسندة: "+linksError.message;return;}teacherSubjectIds=(links||[]).map(x=>String(x.subject_id));if(!teacherSubjectIds.includes(String(subject_id))){status.textContent="هذه المادة غير مسندة إلى حسابك. حدّث إسناد المواد من لوحة المدير ثم أعد المحاولة.";return;}}
 const materialId=form.dataset.materialId||null,old=materialId?teacherMaterialRows.find(x=>x.id===materialId):null,file=document.getElementById("teacherMaterialFile").files?.[0]||null,type=document.getElementById("teacherMaterialType").value;
 if(file&&file.size>50*1024*1024){status.textContent="حجم الملف يتجاوز الحد المسموح (50 MB).";return;}
 button.disabled=true;status.textContent="جارٍ حفظ المحتوى...";let uploadedPath=null;
 try{
  let file_path=old?.file_path||null;
  if(file){const extension=(file.name.match(/\.([a-zA-Z0-9]{1,10})$/)||[])[1]||"bin";uploadedPath=subject_id+"/"+currentProfile.id+"/"+Date.now()+"_file."+extension.toLowerCase();
   const {error:uploadError}=await supabaseClient.storage.from("learning-materials").upload(uploadedPath,file,{upsert:false,contentType:file.type||undefined});
   if(uploadError)throw uploadError;file_path=uploadedPath;
  }
  const payload={subject_id,title:document.getElementById("teacherMaterialTitle").value.trim(),description:document.getElementById("teacherMaterialDescription").value.trim()||null,
   unit_name:document.getElementById("teacherMaterialUnit").value.trim()||null,lesson_name:document.getElementById("teacherMaterialLesson").value.trim()||null,
   content_text:document.getElementById("teacherMaterialContent").value.trim()||null,external_url:document.getElementById("teacherMaterialUrl").value.trim()||null,
   material_type:type,file_path,is_published:document.getElementById("teacherMaterialPublished").checked,...(!materialId?{created_by:currentProfile.id}:{})};
  const result=materialId?await supabaseClient.from("materials").update(payload).eq("id",materialId):await supabaseClient.from("materials").insert(payload);
  if(result.error)throw result.error;if(file&&old?.file_path)await supabaseClient.storage.from("learning-materials").remove([old.file_path]);
  status.textContent=materialId?"تم تحديث المحتوى بنجاح.":"تمت إضافة المحتوى بنجاح.";resetTeacherMaterialForm();await loadTeacherMaterials();
 }catch(err){if(uploadedPath)await supabaseClient.storage.from("learning-materials").remove([uploadedPath]);status.textContent="تعذر حفظ المحتوى: "+(err.message||"خطأ غير معروف");}
 finally{button.disabled=false;}
}
async function deleteTeacherMaterial(id){
 const m=teacherMaterialRows.find(x=>x.id===id);if(!m||!confirm("هل تريد حذف هذا المحتوى؟"))return;
 try{const {error}=await supabaseClient.from("materials").delete().eq("id",id);if(error)throw error;if(m.file_path)await supabaseClient.storage.from("learning-materials").remove([m.file_path]);await loadTeacherMaterials();toast("تم حذف المحتوى.");}
 catch(err){toast("تعذر حذف المحتوى: "+err.message);}
}
async function saveTeacherOwnProfile(event){
 event.preventDefault();if(currentProfile?.role!=="teacher")return;
 const name=document.getElementById("teacherOwnFullName").value.trim(),status=document.getElementById("teacherOwnProfileStatus"),button=event.currentTarget.querySelector('button[type="submit"]');
 if(name.length<3){status.textContent="أدخل الاسم الكامل بشكل صحيح.";return;}button.disabled=true;status.textContent="جارٍ حفظ البيانات...";
 try{const {error}=await supabaseClient.from("profiles").update({full_name:name}).eq("id",currentProfile.id);if(error)throw error;
  const {error:authError}=await supabaseClient.auth.updateUser({data:{full_name:name}});if(authError)throw authError;
  currentProfile.full_name=name;status.textContent="تم تحديث الاسم بنجاح.";const identity=document.getElementById("teacherSignedInAs");if(identity)identity.textContent="الحساب المسجّل حالياً: "+name+(currentUserEmail?" — "+currentUserEmail:"");toast("تم تحديث الملف الشخصي.");
 }catch(err){status.textContent="تعذر تحديث الملف الشخصي: "+err.message;}finally{button.disabled=false;}
}

renderMaterials();
loadPublicTeacherNames();
loadSchoolNews();
setInterval(loadSchoolNews,60000);
restoreAuthSession();
