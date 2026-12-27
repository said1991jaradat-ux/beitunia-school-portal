
let publicSubjects=[],publicAnswers={},publicReviewFlags={},publicRemaining=[],publicExpired=[],publicExamClock=null,publicQuestionClock=null,publicIndex=0,publicResult=null;
function shufflePublicArray(items){
 const a=[...(items||[])];
 for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
 return a;
}
function getPublicOptionValues(options){
 if(Array.isArray(options))return options.filter(v=>v!==null&&v!==undefined&&String(v).trim()!=="");
 if(options&&typeof options==="object")return Object.values(options).filter(v=>v!==null&&v!==undefined&&String(v).trim()!=="");
 return [];
}
function randomizePublicExam(data){
 const questions=shufflePublicArray(Array.isArray(data?.questions)?data.questions:[]);
 return {...data,questions:questions.map(q=>({...q,_shuffledOptions:shufflePublicArray(getPublicOptionValues(q.options))}))};
}
function openLogin(role){if(role==="student"){window.showView("student");loadPublicExamSubjects();return;}loginRole=role;document.getElementById("loginEyebrow").textContent="بوابة المعلم";document.getElementById("loginTitle").textContent="تسجيل دخول المعلم";document.getElementById("loginDescription").textContent="أدخل البريد الإلكتروني وكلمة المرور لحساب المعلم أو المدير.";document.getElementById("loginSymbol").textContent="✎";document.getElementById("loginModal").classList.add("open");}
function getStudentKey(){
 let key=localStorage.getItem("beitunia_student_key");
 if(!key){key=crypto.randomUUID?crypto.randomUUID():String(Date.now())+"-"+Math.random().toString(36).slice(2)+"-"+Math.random().toString(36).slice(2);localStorage.setItem("beitunia_student_key",key);}
 return key;
}
function getStudentName(){return localStorage.getItem("beitunia_student_name")||"";}
function renderPublicSubjectCards(message=""){
 const box=document.querySelector("#student .student-exams-panel");if(!box)return;
 const esc=v=>String(v??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
 const list=Array.isArray(publicSubjects)?publicSubjects:[];
 box.innerHTML="<h2>المواد المتاحة للامتحان</h2>"+(message?'<p class="upload-status">'+esc(message)+'</p>':"")+
 '<div class="public-student-history-tools"><button type="button" class="outline-btn" data-history>عرض سجل نتائجي</button></div>'+
 (list.length?'<div class="public-subject-grid">'+list.map(s=>{
  const id=s.id,name=s.name,count=Number(s.question_count),teacher=s.teacher||"لم يُحدد اسم المعلم بعد";
  return '<article class="public-subject-card"><h3>'+esc(name)+'</h3><p>المعلم: <strong>'+esc(teacher)+'</strong></p><p>الأسئلة المتاحة في البنك: <strong>'+count+'</strong></p><label>عدد الأسئلة التي تريدها<input type="number" id="public-count-'+esc(id)+'" min="1" max="'+count+'" value="'+Math.min(10,count)+'"></label><button class="primary-btn" type="button" data-subject="'+esc(id)+'">متابعة</button></article>';
 }).join("")+'</div>':(message?'':'<p class="upload-status">لا توجد مواد لديها أسئلة امتحانات نشطة حالياً.</p>'));
 box.querySelectorAll("[data-subject]").forEach(btn=>btn.addEventListener("click",()=>showStudentExamStart(btn.dataset.subject)));
 box.querySelector("[data-history]")?.addEventListener("click",loadPublicStudentHistory);
}
function showStudentExamStart(subjectId){
 const s=publicSubjects.find(x=>x.id===subjectId);if(!s)return;
 const box=document.querySelector("#student .student-exams-panel"),count=document.getElementById("public-count-"+subjectId);
 const n=Number(count?.value);if(!Number.isInteger(n)||n<1||n>Number(s.question_count)){toast("اختر عدداً صحيحاً ضمن الأسئلة المتاحة.");return;}
 const esc=v=>String(v??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
 box.innerHTML='<div class="public-exam-start-card"><span class="eyebrow">بيانات الطالب قبل البدء</span><h2>'+esc(s.name)+'</h2><p>المعلم: <strong>'+esc(s.teacher||"لم يُحدد اسم المعلم بعد")+'</strong></p><p>عدد الأسئلة: <strong>'+n+'</strong></p><label for="publicStudentName">اسم الطالب كاملاً</label><input id="publicStudentName" type="text" maxlength="100" autocomplete="name" placeholder="اكتب اسمك كما هو في سجلات المدرسة" value="'+esc(getStudentName())+'"><div class="public-exam-actions"><button class="outline-btn" type="button" id="publicBackSubjects">رجوع</button><button class="primary-btn" type="button" id="publicConfirmStart">ابدأ الامتحان</button></div></div>';
 box.querySelector("#publicBackSubjects").onclick=()=>renderPublicSubjectCards();
 box.querySelector("#publicConfirmStart").onclick=()=>{const name=box.querySelector("#publicStudentName").value.trim();if(name.length<3){toast("يرجى كتابة اسم الطالب كاملاً.");return;}localStorage.setItem("beitunia_student_name",name);startPublicExam(subjectId,name,n);};
}
async function loadPublicExamSubjects(){
 publicSubjects=[];
 renderPublicSubjectCards("جارٍ تحميل المواد المتاحة...");
 try{
  if(!window.supabase||!supabaseClient)throw new Error("تعذر الاتصال بخدمة الامتحانات حالياً.");
  const {data,error}=await supabaseClient.rpc("public_exam_subjects");if(error)throw error;
  const raw=Array.isArray(data)?data:(typeof data==="string"?JSON.parse(data):data&&Array.isArray(data.subjects)?data.subjects:null);
  if(!Array.isArray(raw))throw new Error("تعذر قراءة قائمة المواد من قاعدة البيانات.");
  const teacherMap={"اللغة العربية":"عبد الرحمن انجاص","اللغة الإنجليزية":"تيسير ابو العجين","الثقافة العلمية":"غادة براهمة","التكنولوجيا":"سعيد جرادات"};
  publicSubjects=raw.map(s=>({id:s.id||s.subject_id||s.subject_uuid,name:s.name||s.subject_name||s.title,teacher:s.teacher_name||teacherMap[s.name||s.subject_name||s.title]||"لم يُحدد اسم المعلم بعد",question_count:Number(s.question_count??s.available_questions??s.questions_count??0)})).filter(s=>s.id&&s.name&&Number.isFinite(s.question_count)&&s.question_count>0);
  renderPublicSubjectCards();
 }catch(e){
  console.error("public_exam_subjects:",e);
  renderPublicSubjectCards("تعذر تحميل المواد: "+(e?.message||"خطأ غير معروف")+".");
  const box=document.querySelector("#student .student-exams-panel");
  if(box&&!box.querySelector("[data-retry]")){const b=document.createElement("button");b.className="primary-btn";b.type="button";b.dataset.retry="1";b.textContent="إعادة المحاولة";b.onclick=loadPublicExamSubjects;box.appendChild(b);}
 }
}
async function startPublicExam(subjectId,studentName,questionCount){
 const s=publicSubjects.find(x=>x.id===subjectId),n=Number(questionCount),name=String(studentName||"").trim();
 if(!s||name.length<3||!Number.isInteger(n)||n<1||n>Number(s.question_count)){toast("تحقق من اسم الطالب وعدد الأسئلة.");return;}
 try{
  const {data,error}=await supabaseClient.rpc("public_exam_start",{p_subject_id:subjectId,p_question_count:n,p_student_name:name,p_student_key:getStudentKey(),p_teacher_name:s.teacher||"لم يُحدد اسم المعلم بعد"});
  if(error)throw error;
  activeExam={...randomizePublicExam(data),title:s.name+" - امتحان إلكتروني",student_name:name,teacher_name:s.teacher||"لم يُحدد اسم المعلم بعد",started_client_at:Date.now()};
  publicAnswers={};publicReviewFlags={};publicRemaining=Array(n).fill(60);publicExpired=Array(n).fill(false);publicIndex=0;publicResult=null;renderPublicExam();window.showView("student");startPublicExamClock();
 }catch(e){toast(e.message||"تعذر بدء الامتحان.");}
}
async function loadPublicStudentHistory(){
 const box=document.querySelector("#student .student-exams-panel");if(!box)return;
 box.innerHTML="<h2>سجل نتائجي</h2><p>جارٍ تحميل النتائج...</p>";
 try{
  const {data,error}=await supabaseClient.rpc("public_exam_history",{p_student_key:getStudentKey()});if(error)throw error;
  const rows=Array.isArray(data)?data:(typeof data==="string"?JSON.parse(data):[]);
  const esc=v=>String(v??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  box.innerHTML='<div class="public-result-head"><h2>سجل نتائج '+esc(getStudentName()||"الطالب")+'</h2><p>النتائج المحفوظة على هذا المتصفح</p></div>'+
   (rows.length?'<div class="table-scroll"><table class="question-preview"><thead><tr><th>التاريخ</th><th>المادة</th><th>المعلم</th><th>العلامة</th><th>الصحيحة</th><th>الخاطئة</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(new Date(r.submitted_at).toLocaleString("ar-PS"))+'</td><td>'+esc(r.subject_name)+'</td><td>'+esc(r.teacher_name)+'</td><td>'+esc(r.score)+' / '+esc(r.total)+'</td><td>'+esc(r.correct_count)+'</td><td>'+esc(r.wrong_count)+'</td></tr>').join("")+'</tbody></table></div>':'<p class="upload-status">لا توجد نتائج محفوظة لهذا المتصفح حتى الآن.</p>')+
   '<button class="primary-btn" type="button" data-back>العودة للمواد</button>';
  box.querySelector("[data-back]").onclick=()=>loadPublicExamSubjects();
 }catch(e){box.innerHTML='<h2>تعذر تحميل سجل النتائج</h2><p class="upload-status error">'+esc(e.message)+'</p><button class="primary-btn" data-back>العودة</button>';box.querySelector("[data-back]").onclick=loadPublicExamSubjects;}
}
function publicStatus(i){const id=activeExam.questions[i].id;if(publicAnswers[id]!==undefined)return"answered";if(publicExpired[i])return"unanswered";return i===publicIndex?"waiting":"unanswered";}
function renderPublicExam(){
 const box=document.querySelector("#student .student-exams-panel");if(!box||!activeExam)return;
 const q=activeExam.questions[publicIndex],answered=Object.keys(publicAnswers).length,n=activeExam.questions.length;
 const choices=q._shuffledOptions||getPublicOptionValues(q.options);
 box.innerHTML='<div class="public-exam-top"><div><span class="eyebrow">امتحان إلكتروني</span><h2>'+qEscape(activeExam.title)+'</h2></div><div class="public-clock" id="publicTotalClock">--:--</div></div><div class="public-progress-row"><strong id="publicProgressText">'+answered+' من '+n+'</strong><span>إجابات مكتملة</span></div><div class="public-progress-track"><div id="publicProgressBar" style="width:'+(answered/n*100)+'%"></div></div><div class="public-status-legend"><span class="is-answered">تمت الإجابة: '+answered+'</span><span class="is-waiting">قيد الانتظار: '+(publicStatus(publicIndex)==="waiting"?1:0)+'</span><span class="is-unanswered">لم تتم الإجابة: '+(n-answered-(publicStatus(publicIndex)==="waiting"?1:0))+'</span></div><div class="public-question-nav">'+activeExam.questions.map((x,i)=>'<button class="'+(i===publicIndex?"current ":"")+(publicStatus(i)==="answered"?"answered":publicStatus(i)==="waiting"?"waiting":"unanswered")+'" onclick="goPublicQuestion('+i+')">'+(i+1)+(publicReviewFlags[x.id]?' ★':'')+'</button>').join("")+'</div><div class="public-question-card"><div class="public-question-meta"><strong>السؤال '+(publicIndex+1)+' من '+n+'</strong><span id="publicQuestionClock">01:00</span></div><button type="button" class="public-review-toggle '+(publicReviewFlags[q.id]?'marked':'')+'" onclick="togglePublicReviewFlag(\''+q.id+'\')">'+(publicReviewFlags[q.id]?'★ محدد للمراجعة':'☆ وضع علامة للمراجعة')+'</button><h3>'+qEscape(q.question_text)+'</h3><div class="public-options">'+choices.map(v=>'<label class="'+(publicAnswers[q.id]===v?"selected":"")+'"><input type="radio" name="public-answer" '+(publicAnswers[q.id]===v?"checked":"")+' onchange="savePublicAnswer(\''+q.id+'\',this.value)" value="'+qEscape(v)+'"><span>'+qEscape(v)+'</span></label>').join("")+'</div></div><div class="public-exam-actions"><button class="outline-btn" '+(publicIndex===0?"disabled":"")+' onclick="goPublicQuestion('+(publicIndex-1)+')">السابق</button><button class="primary-btn" onclick="'+(publicIndex===n-1?"confirmPublicSubmit()":"goPublicQuestion("+(publicIndex+1)+")")+'">'+(publicIndex===n-1?"إنهاء وتسليم":"السؤال التالي")+'</button></div>';
 updatePublicProgress();startPublicQuestionClock();
}
function updatePublicProgress(){if(!activeExam)return;const n=activeExam.questions.length,a=Object.keys(publicAnswers).length;const p=document.getElementById("publicProgressText"),b=document.getElementById("publicProgressBar");if(p)p.textContent=a+" من "+n+" تمت الإجابة";if(b)b.style.width=(a/n*100)+"%";const legend=document.querySelector(".public-status-legend");if(legend)legend.innerHTML='<span class="is-answered">تمت الإجابة: '+a+'</span><span class="is-waiting">قيد الانتظار: '+(publicStatus(publicIndex)==="waiting"?1:0)+'</span><span class="is-unanswered">لم تتم الإجابة: '+(n-a-(publicStatus(publicIndex)==="waiting"?1:0))+'</span>';document.querySelectorAll(".public-question-nav button").forEach((x,i)=>{x.className=(i===publicIndex?"current ":"")+(publicStatus(i)==="answered"?"answered":publicStatus(i)==="waiting"?"waiting":"unanswered");const q=activeExam.questions[i];x.textContent=(i+1)+(publicReviewFlags[q.id]?" ★":"");});}
function togglePublicReviewFlag(id){if(!activeExam||!activeExam.questions.some(q=>q.id===id))return;publicReviewFlags[id]=!publicReviewFlags[id];renderPublicExam();}
function savePublicAnswer(id,value){if(publicExpired[publicIndex])return;publicAnswers[id]=value;document.querySelectorAll(".public-options label").forEach(x=>x.classList.toggle("selected",!!x.querySelector("input")?.checked));updatePublicProgress();}
function stopPublicClocks(){clearInterval(publicExamClock);clearInterval(publicQuestionClock);publicExamClock=null;publicQuestionClock=null;}
function startPublicQuestionClock(){clearInterval(publicQuestionClock);const tick=()=>{const el=document.getElementById("publicQuestionClock");if(el)el.textContent="00:"+String(Math.max(0,publicRemaining[publicIndex])).padStart(2,"0");if(publicRemaining[publicIndex]<=0){clearInterval(publicQuestionClock);publicExpired[publicIndex]=true;if(publicIndex<activeExam.questions.length-1){publicIndex++;renderPublicExam();}else submitPublicExam(true);}};tick();publicQuestionClock=setInterval(()=>{if(publicRemaining[publicIndex]>0)publicRemaining[publicIndex]--;tick();},1000);}
function goPublicQuestion(i){if(!activeExam||i<0||i>=activeExam.questions.length)return;if(publicExpired[i]){toast("انتهى وقت هذا السؤال.");return;}publicIndex=i;renderPublicExam();}
function startPublicExamClock(){stopPublicClocks();const deadline=Date.parse(activeExam.started_at)+activeExam.duration_seconds*1000;const tick=()=>{const left=Math.max(0,deadline-Date.now()),el=document.getElementById("publicTotalClock");if(el)el.textContent=Math.floor(left/60000)+":"+String(Math.floor(left/1000)%60).padStart(2,"0");if(left<=0)submitPublicExam(true);};tick();publicExamClock=setInterval(tick,1000);}
function confirmPublicSubmit(){if(!activeExam)return;const unanswered=activeExam.questions.length-Object.keys(publicAnswers).length;const flagged=activeExam.questions.filter(q=>publicReviewFlags[q.id]).length;const notices=[];if(flagged)notices.push("لديك "+flagged+" سؤال/أسئلة وضعت عليها علامة للمراجعة.");if(unanswered)notices.push("لديك "+unanswered+" سؤال/أسئلة دون إجابة.");if(notices.length&&!confirm(notices.join("\n")+"\nهل تريد تسليم الامتحان على أي حال؟"))return;submitPublicExam(false);}
async function submitPublicExam(auto){if(!activeExam||activeExam.submitting)return;activeExam.submitting=true;stopPublicClocks();const box=document.querySelector("#student .student-exams-panel");box.innerHTML="<h2>جارٍ تصحيح الامتحان...</h2>";try{const {data,error}=await supabaseClient.rpc("public_exam_submit",{p_attempt_id:activeExam.attempt_id,p_answers:publicAnswers});if(error)throw error;publicResult=data;activeExam=null;renderPublicResult(auto);}catch(e){activeExam.submitting=false;toast("تعذر تسليم الامتحان: "+e.message);box.innerHTML='<p class="upload-status error">'+qEscape(e.message)+'</p><button class="primary-btn" onclick="loadPublicExamSubjects()">العودة للمواد</button>';}}
function renderPublicResult(auto){const box=document.querySelector("#student .student-exams-panel"),r=publicResult;if(!box||!r)return;box.innerHTML='<div class="public-result-head"><span class="eyebrow">انتهى الامتحان</span><h2>نتيجتك</h2><div class="public-score">'+r.score+' <small>/ '+r.total+'</small></div><p>الإجابات الصحيحة: '+r.correct_count+' • الخاطئة أو غير المجابة: '+r.wrong_count+'</p>'+(auto?'<p>تم التسليم تلقائياً عند انتهاء الوقت.</p>':'')+'</div><h3>مراجعة الأسئلة</h3><div class="public-review-list">'+(r.review||[]).map((q,i)=>'<article class="public-review-item '+(q.is_correct?"correct":"wrong")+'"><strong>السؤال '+(i+1)+': '+qEscape(q.question_text)+'</strong><p>إجابتك: '+qEscape(q.your_answer||"لم تتم الإجابة")+'</p><p>الإجابة الصحيحة: <strong>'+qEscape(q.correct_answer)+'</strong></p><span>'+(q.is_correct?"إجابة صحيحة":"إجابة خاطئة")+'</span></article>').join("")+'</div><button class="primary-btn" onclick="publicResult=null;loadPublicExamSubjects()">العودة إلى المواد</button>';}

async function loadPublicStaffResults(){
 const panel=document.getElementById("publicStaffResults");
 const content=document.getElementById("publicStaffResultsContent");
 const button=document.getElementById("publicStaffResultsButton");
 if(!panel||!content){toast("تعذر فتح لوحة النتائج. حدّث الصفحة وحاول مجدداً.");return;}
 panel.hidden=false;
 panel.scrollIntoView({behavior:"smooth",block:"start"});
 content.innerHTML="<p>جارٍ الاتصال بقاعدة البيانات وتحميل النتائج...</p>";
 if(button)button.disabled=true;
 try{
  if(!window.supabase||!supabaseClient)throw new Error("اتصال قاعدة البيانات غير جاهز. أعد تحميل الصفحة.");
  const {data,error}=await supabaseClient.rpc("public_exam_staff_results");
  if(error)throw error;
  let rows=data;
  if(typeof rows==="string")rows=JSON.parse(rows);
  if(rows&& !Array.isArray(rows) && Array.isArray(rows.results))rows=rows.results;
  if(!Array.isArray(rows))throw new Error("وصل رد غير متوقع من قاعدة البيانات: "+JSON.stringify(rows).slice(0,400));
  const esc=v=>String(v??"—").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const isAdmin=currentProfile?.role==="admin";
  const percentages=rows.map(r=>Number(r.total)>0?(Number(r.score)/Number(r.total))*100:0);
  const average=percentages.length?percentages.reduce((a,b)=>a+b,0)/percentages.length:0;
  const passed=percentages.filter(x=>x>=50).length;
  const stats='<div class="teacher-result-stats" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:16px 0"><div class="exam-list-item"><strong>'+rows.length+'</strong><span>إجمالي النتائج</span></div><div class="exam-list-item"><strong>'+average.toFixed(1)+'%</strong><span>متوسط العلامات</span></div><div class="exam-list-item"><strong>'+(percentages.length?(passed/percentages.length*100).toFixed(1):"0.0")+'%</strong><span>نسبة النجاح (50% فأعلى)</span></div></div>';
  content.innerHTML=stats+'<p>عدد النتائج في المواد المسندة: <strong>'+rows.length+'</strong></p>'+
   (rows.length?'<div class="table-scroll"><table class="question-preview"><thead><tr><th>اسم الطالب</th><th>المادة</th><th>المعلم</th><th>العلامة</th><th>الصحيحة</th><th>الخاطئة</th><th>تاريخ التسليم</th>'+(isAdmin?'<th>إجراء</th>':'')+'</tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.student_name)+'</td><td>'+esc(r.subject_name)+'</td><td>'+esc(r.teacher_name)+'</td><td>'+esc(r.score)+' / '+esc(r.total)+'</td><td>'+esc(r.correct_count)+'</td><td>'+esc(r.wrong_count)+'</td><td>'+esc(r.submitted_at?new Date(r.submitted_at).toLocaleString("ar-PS"):"—")+'</td>'+(isAdmin?'<td><button type="button" class="outline-btn" onclick="deletePublicExamResult(\''+esc(r.id)+'\')">حذف</button></td>':'')+'</tr>').join("")+'</tbody></table></div>':'<p class="upload-status">لا توجد نتائج مسلّمة في موادك حتى الآن.</p>');
 }catch(e){
  console.error("public_exam_staff_results:",e);
  content.innerHTML='<p class="upload-status error"><strong>تعذر تحميل النتائج:</strong> '+String(e.message||e).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))+'</p><p>تم فتح لوحة النتائج بنجاح، لكن خدمة قاعدة البيانات أعادت خطأ. احتفظ بنص هذه الرسالة لتحديد الإصلاح.</p>';
 }finally{if(button)button.disabled=false;}
}

async function deletePublicExamResult(attemptId){
 if(currentProfile?.role!=="admin"){toast("حذف النتائج متاح للمدير فقط.");return;}
 if(!attemptId)return;
 if(!confirm("هل أنت متأكد من حذف نتيجة هذا الطالب نهائياً؟ لا يمكن التراجع عن الحذف."))return;
 const content=document.getElementById("publicStaffResultsContent");
 if(content)content.insertAdjacentHTML("afterbegin","<p>جارٍ حذف النتيجة...</p>");
 try{
  const {data,error}=await supabaseClient.rpc("public_exam_delete_result",{p_attempt_id:attemptId});
  if(error)throw error;
  if(data!==true && data!=="true")throw new Error("لم تؤكد قاعدة البيانات حذف النتيجة.");
  await loadPublicStaffResults();
  toast("تم حذف النتيجة.");
 }catch(e){
  console.error("public_exam_delete_result:",e);
  if(content)content.insertAdjacentHTML("afterbegin",'<p class="upload-status error">تعذر حذف النتيجة: '+String(e.message||e).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))+'</p>');
 }
}
window.deletePublicExamResult=deletePublicExamResult;

function installPublicStaffResults(){}

function initPublicExamPortal(){
 installPublicStaffResults();
 const params=new URLSearchParams(window.location.search);
 if(params.get("student")==="1"){
  if(typeof window.showView==="function")window.showView("student");
  const panel=document.querySelector("#student .student-exams-panel");
  if(panel)panel.innerHTML="<h2>المواد المتاحة للامتحان</h2><p>جارٍ الاتصال بقاعدة بيانات الامتحانات...</p>";
  loadPublicExamSubjects();
 }else if(document.getElementById("student")?.classList.contains("active")){
  loadPublicExamSubjects();
 }
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initPublicExamPortal,{once:true});
else initPublicExamPortal();

function openPublicStudentPortal(){if(typeof window.showView==="function")window.showView("student");const panel=document.querySelector("#student .student-exams-panel");if(panel)panel.innerHTML="<h2>المواد المتاحة للامتحان</h2><p>جارٍ تحميل المواد...</p>";loadPublicExamSubjects();}

// Expose student portal handlers explicitly for inline page actions.
window.openLogin=openLogin;window.openPublicStudentPortal=openPublicStudentPortal;window.loadPublicExamSubjects=loadPublicExamSubjects;window.startPublicExam=startPublicExam;window.loadPublicStudentHistory=loadPublicStudentHistory;window.loadPublicStaffResults=loadPublicStaffResults;window.goPublicQuestion=goPublicQuestion;window.togglePublicReviewFlag=togglePublicReviewFlag;window.savePublicAnswer=savePublicAnswer;window.confirmPublicSubmit=confirmPublicSubmit;window.submitPublicExam=submitPublicExam;
