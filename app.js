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
function filterMaterials(){const q=document.getElementById('materialSearch').value.trim();const b=document.getElementById('branchFilter').value;renderMaterials(materials.filter(m=>(m.name.includes(q)||m.desc.includes(q))&&(b==='all'||m.branch===b)));}
let loginRole='student';
function openLogin(role){loginRole=role;document.getElementById('loginEyebrow').textContent=role==='teacher'?'بوابة المعلم':'بوابة الطالب';document.getElementById('loginTitle').textContent=role==='teacher'?'تسجيل دخول المعلم':'تسجيل دخول الطالب';document.getElementById('loginDescription').textContent=role==='teacher'?'أدخل بيانات حساب المعلم المعتمد.':'أدخل بيانات حسابك المدرسي للمتابعة إلى الامتحانات.';document.getElementById('loginSymbol').textContent=role==='teacher'?'✎':'🎓';document.getElementById('loginModal').classList.add('open');}
function closeLogin(){document.getElementById('loginModal').classList.remove('open')}
function demoLogin(e){e.preventDefault();closeLogin();toast('واجهة الدخول جاهزة شكلياً؛ سيتم تفعيل الحسابات بعد ربط Supabase.');}
function toast(msg){const el=document.getElementById('toast');el.textContent=msg;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),3000)}
renderMaterials();
