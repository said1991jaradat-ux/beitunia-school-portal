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
function importQuestionRows(){if(!pendingQuestionRows.length||pendingQuestionRows.some(q=>q.issues.length))return;const existing=JSON.parse(localStorage.getItem("beitunia_question_bank")||"[]");const added=pendingQuestionRows.map(q=>({subject:q.subject,unit_name:q.unit,lesson_name:q.lesson,unit_lesson:q.unitLesson,question_text:q.question,question_type:"mcq",options:q.options,correct_answer:q.answer,points:1,explanation:"",imported_at:new Date().toISOString()}));const all=removeDuplicateQuestions(existing.concat(added));const newlyAdded=all.length-removeDuplicateQuestions(existing).length;localStorage.setItem("beitunia_question_bank",JSON.stringify(all));pendingQuestionRows=[];document.getElementById("questionPreviewWrap").hidden=true;document.getElementById("importQuestionsBtn").disabled=true;document.getElementById("questionUploadStatus").className="upload-status success";document.getElementById("questionUploadStatus").textContent="تمت إضافة "+Math.max(0,newlyAdded)+" سؤالاً جديداً، وتم تجاهل الأسئلة المكررة.";document.getElementById("questionFile").value="";document.getElementById("questionFileName").textContent="لم يتم اختيار ملف بعد";refreshSavedQuestionCount();renderQuestionBank()}
function refreshSavedQuestionCount(){const el=document.getElementById("savedQuestionCount");if(!el)return;try{const rows=JSON.parse(localStorage.getItem("beitunia_question_bank")||"[]");el.textContent=rows.length?"إجمالي الأسئلة المحفوظة على هذا الجهاز: "+rows.length:"لا توجد أسئلة محفوظة محلياً بعد."}catch{el.textContent=""}}


function readQuestionBank(){try{const data=JSON.parse(localStorage.getItem("beitunia_question_bank")||"[]");return Array.isArray(data)?data:[]}catch{return[]}}
function questionFingerprint(q){
 const o=q.options||{};
 const opts=Array.isArray(o)?o:[o.A??o.option1??o["الخيار 1"]??"",o.B??o.option2??o["الخيار 2"]??"",o.C??o.option3??o["الخيار 3"]??"",o.D??o.option4??o["الخيار 4"]??""];
 return [qNorm(q.subject||""),qNorm(q.unit_lesson||[q.unit_name,q.lesson_name].filter(Boolean).join(" / ")),qNorm(q.question_text??q.question??""),...opts.map(qNorm),qNorm(q.correct_answer??q.answer??"")].join("|");
}
function removeDuplicateQuestions(rows){
 const seen=new Set();
 return rows.filter(q=>{const key=questionFingerprint(q);if(seen.has(key))return false;seen.add(key);return true});
}
function cleanSavedQuestionDuplicates(){
 const rows=readQuestionBank(),unique=removeDuplicateQuestions(rows);
 if(unique.length!==rows.length)localStorage.setItem("beitunia_question_bank",JSON.stringify(unique));
 return unique;
}

function renderQuestionBank(){
 const body=document.getElementById("questionBankBody");if(!body)return;
 const query=(document.getElementById("bankSearch")?.value||"").trim().toLowerCase();
 const subject=(document.getElementById("bankSubjectFilter")?.value||"");
 const all=cleanSavedQuestionDuplicates();
 const visible=all.map((q,index)=>({...q,_index:index})).filter(q=>(!subject||q.subject===subject)&&(!query||[q.question_text,q.unit_lesson,q.unit_name,q.lesson_name,q.subject].join(" ").toLowerCase().includes(query)));
 document.getElementById("bankSummary").textContent="عدد الأسئلة: "+all.length+" | المعروض: "+visible.length;
 body.innerHTML=visible.map(q=>'<tr><td>'+(q._index+1)+'</td><td>'+qEscape(q.subject||"—")+'</td><td>'+qEscape(q.unit_lesson||[q.unit_name,q.lesson_name].filter(Boolean).join(" / ")||"—")+'</td><td>'+qEscape(fullQuestion)+'</td><td>'+qEscape(fullAnswer)+'</td><td><div class="bank-actions"><button type="button" onclick="editBankQuestion('+q._index+')">تعديل</button><button type="button" class="delete-question" onclick="deleteBankQuestion('+q._index+')">حذف</button></div></td></tr>').join("");
 document.getElementById("bankEmpty").hidden=visible.length>0;
}
function editBankQuestion(index){
 const q=readQuestionBank()[index];if(!q)return;
 const rawOptions=q.options||{};
 const options=Array.isArray(rawOptions)
  ? {A:rawOptions[0]||"",B:rawOptions[1]||"",C:rawOptions[2]||"",D:rawOptions[3]||""}
  : {A:rawOptions.A??rawOptions.option1??rawOptions["الخيار 1"]??"",B:rawOptions.B??rawOptions.option2??rawOptions["الخيار 2"]??"",C:rawOptions.C??rawOptions.option3??rawOptions["الخيار 3"]??"",D:rawOptions.D??rawOptions.option4??rawOptions["الخيار 4"]??""};
 const fullQuestion=q.question_text??q.question??"";
 const fullAnswer=q.correct_answer??q.answer??q.correctAnswer??"";
 let modal=document.getElementById("bankEditModal");
 if(!modal){modal=document.createElement("div");modal.id="bankEditModal";modal.className="bank-edit-overlay";document.body.appendChild(modal)}
 modal.innerHTML='<div class="bank-edit-dialog" role="dialog" aria-modal="true" aria-labelledby="bankEditTitle"><div class="bank-edit-head"><div><span class="eyebrow">تعديل السؤال</span><h2 id="bankEditTitle">تعديل بيانات السؤال كاملة</h2><p>عدّل السؤال والخيارات والإجابة في نموذج واحد، ثم احفظ التغييرات.</p></div><button type="button" class="bank-edit-close" onclick="closeBankEditor()">×</button></div><form onsubmit="saveBankQuestion(event,'+index+')"><label>الوحدة / الدرس<input id="editBankUnit" value="'+qEscape(q.unit_lesson||[q.unit_name,q.lesson_name].filter(Boolean).join(" / "))+'" required></label><label>نص السؤال<textarea id="editBankQuestion" rows="3" required>'+qEscape(q.question_text||"")+'</textarea></label><div class="bank-edit-options"><label>الخيار 1<input id="editBankA" value="'+qEscape(options.A||"")+'" required></label><label>الخيار 2<input id="editBankB" value="'+qEscape(options.B||"")+'" required></label><label>الخيار 3<input id="editBankC" value="'+qEscape(options.C||"")+'" required></label><label>الخيار 4<input id="editBankD" value="'+qEscape(options.D||"")+'" required></label></div><label>الإجابة الصحيحة (اكتب نص الخيار كما هو)<input id="editBankAnswer" value="'+qEscape(q.correct_answer||"")+'" required></label><div class="bank-edit-actions"><button type="button" class="bank-edit-cancel" onclick="closeBankEditor()">إلغاء</button><button type="submit" class="primary-btn">حفظ التعديلات</button></div></form></div>';
 modal.classList.add("open");
}
function closeBankEditor(){const modal=document.getElementById("bankEditModal");if(modal)modal.classList.remove("open")}
function saveBankQuestion(event,index){
 event.preventDefault();const rows=readQuestionBank(),q=rows[index];if(!q)return;
 const get=id=>document.getElementById(id)?.value.trim()||"";
 const question=get("editBankQuestion"),unitLesson=get("editBankUnit");
 const options={A:get("editBankA"),B:get("editBankB"),C:get("editBankC"),D:get("editBankD")},answer=get("editBankAnswer");
 if(!question||!unitLesson||Object.values(options).some(v=>!v)||!answer){toast("يرجى تعبئة جميع الحقول.");return}
 if(!Object.values(options).some(v=>qNorm(v)===qNorm(answer))){toast("الإجابة الصحيحة يجب أن تطابق نص أحد الخيارات تماماً.");return}
 rows[index]={...q,question_text:question,options,correct_answer:answer,unit_lesson:unitLesson,unit_name:unitLesson.split("/")[0]?.trim()||"",lesson_name:unitLesson.split("/").slice(1).join("/").trim()};
 localStorage.setItem("beitunia_question_bank",JSON.stringify(rows));closeBankEditor();renderQuestionBank();refreshSavedQuestionCount();toast("تم تحديث السؤال وجميع خياراته.");
}
function deleteBankQuestion(index){
 const rows=readQuestionBank();if(!rows[index])return;
 if(!confirm("هل أنت متأكد من حذف هذا السؤال نهائياً من البنك المحلي؟"))return;
 rows.splice(index,1);localStorage.setItem("beitunia_question_bank",JSON.stringify(rows));renderQuestionBank();refreshSavedQuestionCount();toast("تم حذف السؤال.");
}
refreshSavedQuestionCount();
renderQuestionBank();
