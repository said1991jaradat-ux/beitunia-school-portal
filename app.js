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
function showView(id){document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));document.getElementById(id).classList.add('active');window.scrollTo({top:0,behavior:'smooth'});}
function renderMaterials(list=materials){document.getElementById('materialGrid').innerHTML=list.map(m=>`<article class="material-card"><div class="subject-icon">${m.icon}</div><h3>${m.name}</h3><p>${m.desc}</p>${m.teacher?`<p class="subject-teacher">المعلم: <strong>${m.teacher}</strong></p>`:""}<span class="tag">${m.branch==='مشترك'?'مشترك':`الفرع ${m.branch}`}</span><div style="margin-top:15px"><button onclick="toast('سيتم إضافة ملفات المادة بعد تجهيز حساب المعلم')">عرض الملفات التعليمية</button></div></article>`).join('');}
function filterMaterials(){const search=document.getElementById('materialSearch');const branch=document.getElementById('branchFilter');const q=(search?.value||'').trim();const b=branch?.value||'all';renderMaterials(materials.filter(m=>(m.name.includes(q)||m.desc.includes(q))&&(b==='all'||m.branch===b)));}
let loginRole='student';
function openLogin(role){loginRole=role;document.getElementById('loginEyebrow').textContent=role==='teacher'?'بوابة المعلم':'بوابة الطالب';document.getElementById('loginTitle').textContent=role==='teacher'?'تسجيل دخول المعلم':'تسجيل دخول الطالب';document.getElementById('loginDescription').textContent=role==='teacher'?'أدخل بيانات حساب المعلم المعتمد.':'أدخل بيانات حسابك المدرسي للمتابعة إلى الامتحانات.';document.getElementById('loginSymbol').textContent=role==='teacher'?'✎':'🎓';document.getElementById('loginModal').classList.add('open');}
function closeLogin(){document.getElementById('loginModal').classList.remove('open')}
function demoLogin(e){e.preventDefault();closeLogin();toast('واجهة الدخول جاهزة شكلياً؛ سيتم تفعيل الحسابات بعد ربط Supabase.');}
function toast(msg){const el=document.getElementById('toast');el.textContent=msg;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),3000)}
renderMaterials();


let pendingQuestionRows=[];
const qAliases={unit_lesson:["الوحدة / الدرس","الوحدة/الدرس","الوحدة والدرس"],question:["نص السؤال"],a:["الخيار 1"],b:["الخيار 2"],c:["الخيار 3"],d:["الخيار 4"],answer:["الإجابة الصحيحة","الاجابة الصحيحة"]};
function qNorm(v){return String(v??"").trim().toLowerCase().replace(/[\\u064B-\\u065F\\u0670]/g,"").replace(/[ـ\\s_]+/g," ")}
function qField(row,key){const names=qAliases[key].map(qNorm);const k=Object.keys(row).find(h=>names.includes(qNorm(h)));return k===undefined?"":String(row[k]??"").trim()}
function qEscape(v){return String(v??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]))}
async function handleQuestionFile(event){
 const file=event.target.files&&event.target.files[0];if(!file)return;
 const status=document.getElementById("questionUploadStatus");document.getElementById("questionFileName").textContent=file.name;status.className="upload-status";status.textContent="جارٍ قراءة الملف...";document.getElementById("importQuestionsBtn").disabled=true;pendingQuestionRows=[];
 try{
  const subjectSelect=document.getElementById("questionSubject");if(!subjectSelect)throw new Error("نسخة صفحة المعلم غير محدثة. حدّث الصفحة تحديثاً كاملاً ثم حاول مجدداً.");const selectedSubject=subjectSelect.value;if(!selectedSubject)throw new Error("اختر المادة أولاً قبل رفع الملف.");
  if(!window.XLSX)throw new Error("تعذّر تحميل قارئ Excel. حدّث الصفحة وحاول مجدداً.");
  const wb=XLSX.read(await file.arrayBuffer(),{type:"array"});const rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:"",raw:false});if(!rows.length)throw new Error("الملف فارغ أو لا يحتوي أسئلة.");
  pendingQuestionRows=rows.map((r,i)=>{const unitLesson=qField(r,"unit_lesson"),question=qField(r,"question"),options={A:qField(r,"a"),B:qField(r,"b"),C:qField(r,"c"),D:qField(r,"d")},answer=qField(r,"answer"),issues=[];if(!question)issues.push("نص السؤال مفقود");if(Object.values(options).some(v=>!v))issues.push("يجب تعبئة الخيارات الأربعة");if(!answer)issues.push("الإجابة الصحيحة مفقودة");else if(!Object.values(options).some(v=>qNorm(v)===qNorm(answer)))issues.push("نص الإجابة لا يطابق أي خيار");const parts=unitLesson.split("/").map(x=>x.trim());return{rowNumber:i+2,subject:selectedSubject,unit:parts[0]||"",lesson:parts.slice(1).join(" / "),unitLesson,question,type:"mcq",options,answer,points:1,explanation:"",issues}});
  renderQuestionPreview();const invalid=pendingQuestionRows.filter(q=>q.issues.length).length;status.className="upload-status "+(invalid?"error":"success");status.textContent="تمت قراءة "+pendingQuestionRows.length+" سؤالاً. "+(invalid?"هناك "+invalid+" صفوف تحتاج إلى تصحيح.":"كل الصفوف اجتازت التحقق الأولي.");document.getElementById("importQuestionsBtn").disabled=invalid>0;
 }catch(err){status.className="upload-status error";status.textContent=err.message;document.getElementById("questionPreviewWrap").hidden=true}
}
function renderQuestionPreview(){const wrap=document.getElementById("questionPreviewWrap"),body=document.getElementById("questionPreviewBody");wrap.hidden=false;document.getElementById("questionPreviewCount").textContent="("+pendingQuestionRows.length+")";body.innerHTML=pendingQuestionRows.slice(0,100).map(q=>'<tr class="'+(q.issues.length?"row-error":"")+'"><td>'+q.rowNumber+'</td><td>'+qEscape(q.subject)+'</td><td>'+qEscape(q.question)+'</td><td>'+(q.type==="mcq"?"اختيار من متعدد":q.type==="true_false"?"صح وخطأ":q.type==="essay"?"مقالي":"إجابة قصيرة")+'</td><td>'+qEscape(q.answer||"—")+'</td><td>'+(q.issues.length?qEscape(q.issues.join("، ")):"سليم")+'</td></tr>').join("");if(pendingQuestionRows.length>100)body.insertAdjacentHTML("beforeend",'<tr><td colspan="6">تُعرض أول 100 نتيجة فقط.</td></tr>')}
function importQuestionRows(){if(!pendingQuestionRows.length||pendingQuestionRows.some(q=>q.issues.length))return;const existing=JSON.parse(localStorage.getItem("beitunia_question_bank")||"[]");const added=pendingQuestionRows.map(q=>({subject:q.subject,unit_name:q.unit,lesson_name:q.lesson,unit_lesson:q.unitLesson,question_text:q.question,question_type:"mcq",options:q.options,correct_answer:q.answer,points:1,explanation:"",imported_at:new Date().toISOString()}));const all=existing.concat(added);localStorage.setItem("beitunia_question_bank",JSON.stringify(all));pendingQuestionRows=[];document.getElementById("questionPreviewWrap").hidden=true;document.getElementById("importQuestionsBtn").disabled=true;document.getElementById("questionUploadStatus").className="upload-status success";document.getElementById("questionUploadStatus").textContent="تمت إضافة "+added.length+" سؤالاً إلى بنك مادة "+added[0].subject+" المحلي.";document.getElementById("questionFile").value="";document.getElementById("questionFileName").textContent="لم يتم اختيار ملف بعد";refreshSavedQuestionCount();renderQuestionBank()}
function refreshSavedQuestionCount(){const el=document.getElementById("savedQuestionCount");if(!el)return;try{const rows=JSON.parse(localStorage.getItem("beitunia_question_bank")||"[]");el.textContent=rows.length?"إجمالي الأسئلة المحفوظة على هذا الجهاز: "+rows.length:"لا توجد أسئلة محفوظة محلياً بعد."}catch{el.textContent=""}}


function readQuestionBank(){try{const data=JSON.parse(localStorage.getItem("beitunia_question_bank")||"[]");return Array.isArray(data)?data:[]}catch{return[]}}
function renderQuestionBank(){
 const body=document.getElementById("questionBankBody");if(!body)return;
 const query=(document.getElementById("bankSearch")?.value||"").trim().toLowerCase();
 const subject=(document.getElementById("bankSubjectFilter")?.value||"");
 const all=readQuestionBank();
 const visible=all.map((q,index)=>({...q,_index:index})).filter(q=>(!subject||q.subject===subject)&&(!query||[q.question_text,q.unit_lesson,q.unit_name,q.lesson_name,q.subject].join(" ").toLowerCase().includes(query)));
 document.getElementById("bankSummary").textContent="عدد الأسئلة: "+all.length+" | المعروض: "+visible.length;
 body.innerHTML=visible.map(q=>'<tr><td>'+(q._index+1)+'</td><td>'+qEscape(q.subject||"—")+'</td><td>'+qEscape(q.unit_lesson||[q.unit_name,q.lesson_name].filter(Boolean).join(" / ")||"—")+'</td><td>'+qEscape(q.question_text||"")+'</td><td>'+qEscape(q.correct_answer||"")+'</td><td><div class="bank-actions"><button type="button" onclick="editBankQuestion('+q._index+')">تعديل</button><button type="button" class="delete-question" onclick="deleteBankQuestion('+q._index+')">حذف</button></div></td></tr>').join("");
 document.getElementById("bankEmpty").hidden=visible.length>0;
}
function editBankQuestion(index){
 const rows=readQuestionBank(),q=rows[index];if(!q)return;
 const question=prompt("تعديل نص السؤال:",q.question_text||"");if(question===null)return;if(!question.trim()){toast("لا يمكن ترك نص السؤال فارغاً.");return}
 const labels=["A","B","C","D"];const options={...(q.options||{})};
 for(const key of labels){const value=prompt("تعديل الخيار "+key+":",options[key]||"");if(value===null)return;if(!value.trim()){toast("يجب تعبئة الخيارات الأربعة.");return}options[key]=value.trim()}
 const answer=prompt("اكتب نص الإجابة الصحيحة كما يظهر في أحد الخيارات:",q.correct_answer||"");if(answer===null)return;
 if(!labels.some(key=>qNorm(options[key])===qNorm(answer))){toast("الإجابة الصحيحة يجب أن تطابق نص أحد الخيارات.");return}
 const unitLesson=prompt("الوحدة / الدرس:",q.unit_lesson||[q.unit_name,q.lesson_name].filter(Boolean).join(" / "));if(unitLesson===null)return;
 rows[index]={...q,question_text:question.trim(),options,correct_answer:answer.trim(),unit_lesson:unitLesson.trim(),unit_name:unitLesson.split("/")[0]?.trim()||"",lesson_name:unitLesson.split("/").slice(1).join("/").trim()};
 localStorage.setItem("beitunia_question_bank",JSON.stringify(rows));renderQuestionBank();refreshSavedQuestionCount();toast("تم تحديث السؤال.");
}
function deleteBankQuestion(index){
 const rows=readQuestionBank();if(!rows[index])return;
 if(!confirm("هل أنت متأكد من حذف هذا السؤال نهائياً من البنك المحلي؟"))return;
 rows.splice(index,1);localStorage.setItem("beitunia_question_bank",JSON.stringify(rows));renderQuestionBank();refreshSavedQuestionCount();toast("تم حذف السؤال.");
}
refreshSavedQuestionCount();
renderQuestionBank();
