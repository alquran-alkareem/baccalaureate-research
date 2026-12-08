/* بيانات الوضع التجريبي.
 * عيّنة محفوظة بنفس شكل نتيجة البحث الحقيقي، عشان الأداة تشتغل وتتعرض قبل ما يبقى فيه مفتاح.
 * كل رابط هنا اتأكد إنه شغال وبيوصل لصفحة عنوانها مطابق لما مكتوب (مش تخمين).
 */
window.ABHATH_DEMO = {
  demo: true,
  topic: 'أثر وقت بداية المدرسة على نوم المراهقين وتحصيلهم الدراسي',
  meta: { subject: 'العلوم المتكاملة', grade: 'تانية بكالوريا', language: 'ar', sourceCount: 8 },
  generatedAt: '2026-12-08T10:00:00.000Z',
  summary: 'الأدلة المتاحة بتتفق إن نوم المراهقين بيتأثر بوقت بداية المدرسة أكتر من أي حاجة تانية يقدر الطالب يتحكم فيها لوحده. التوصيات الرسمية بتحدد 8 إلى 10 ساعات نوم كل 24 ساعة للمراهقين من 13 لـ18 سنة، ورغم كده نسبة قليلة من المدارس بتبدأ 8:30 أو بعدها.\n\nأقوى تجربة ميدانية اتقاست بجهاز على اليد كانت في سياتل: لما بداية المدارس الثانوية اتأخرت من 7:50 لـ8:45، متوسط النوم اليومي زاد 34 دقيقة، والدرجات زادت 4.5% في المتوسط، والحضور اتحسن. النقطة المهمة للبحث إن الطالب نفسه مش قادر يغيّر وقت بداية مدرسته، فالتغييرات اللي في إيده هي اللي بتظبط مواعيد النوم والواجبات والشاشات، والبحث لازم يوضّح الفرق ده.',
  outline: [
    { title: 'مقدمة: ليه نوم المراهقين مشكلة جماعية مش مشكلة فردية', description: 'تأخير الساعة البيولوجية في المراهقة، وحجم المشكلة، وسؤال البحث.' },
    { title: 'احتياج المراهقين للنوم: الأرقام الرسمية', description: 'توصية AASM لـ8–10 ساعات، وإيه اللي بيحصل لما النوم يقل، وحدود الأدلة (ارتباط مش سببية دايمًا).' },
    { title: 'وقت بداية المدرسة والساعة البيولوجية', description: 'ليه البداية المبكرة بتقصّ النوم من الآخر مش من الأول، ودور المواصلات في اليوم الدراسي.' },
    { title: 'الأدلة من المدارس اللي أخّرت البداية', description: 'تجربة سياتل: التصميم، القياس بجهاز Actiwatch، النتائج، والتحذيرات المنهجية.' },
    { title: 'اللي في إيد الطالب يعمله', description: 'نافذة نوم ثابتة، الواجبات قبل العشا، الشاشات خارج غرفة النوم، وتقييم كل تغيير بالتكلفة والسرعة.' }
  ],
  findings: [
    {
      claim: 'المراهقون من 13 لـ18 سنة محتاجين من 8 لـ10 ساعات نوم كل 24 ساعة بشكل منتظم للحصول على أفضل حالة صحية.',
      grounded: true,
      source: { title: 'Recommended Amount of Sleep for Pediatric Populations: A Consensus Statement of the American Academy of Sleep Medicine', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4877308/' }
    },
    {
      claim: 'النوم المنتظم أقل من المعدل الموصى به مرتبط بمشاكل في الانتباه والسلوك والتعلّم، وبيرفع خطر الحوادث والإصابات والاكتئاب.',
      grounded: true,
      source: { title: 'Recommended Amount of Sleep for Pediatric Populations: A Consensus Statement of the American Academy of Sleep Medicine', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4877308/' }
    },
    {
      claim: 'في العام الدراسي 2011–12 كان متوسط بداية اليوم الدراسي في المدارس الحكومية الأمريكية 8:03 صباحًا، و17.7% بس من المدارس كانت بتبدأ 8:30 أو بعدها.',
      grounded: true,
      source: { title: 'School Start Times for Middle School and High School Students — United States, 2011–12 School Year (CDC MMWR)', url: 'https://www.cdc.gov/mmwr/preview/mmwrhtml/mm6430a1.htm' }
    },
    {
      claim: 'الأكاديمية الأمريكية لطب الأطفال أوصت إن المدارس المتوسطة والثانوية تبدأ في 8:30 صباحًا أو بعدها، وده كان متحقق في مدرسة واحدة من كل ست مدارس تقريبًا وقت القياس.',
      grounded: true,
      source: { title: 'School Start Times for Middle School and High School Students — United States, 2011–12 School Year (CDC MMWR)', url: 'https://www.cdc.gov/mmwr/preview/mmwrhtml/mm6430a1.htm' }
    },
    {
      claim: 'لما منطقة مدارس سياتل أخّرت بداية المدارس الثانوية من 7:50 لـ8:45 صباحًا، متوسط مدة النوم اليومي زاد 34 دقيقة (من 6 ساعات و50 دقيقة لـ7 ساعات و24 دقيقة)، والقياس كان بجهاز على معصم الطالب مش باستبيان.',
      grounded: true,
      source: { title: 'Sleepmore in Seattle: Later school start times are associated with more sleep and better performance in high school students', url: 'https://www.science.org/doi/10.1126/sciadv.aau6200' }
    },
    {
      claim: 'في نفس الدراسة، متوسط الدرجات زاد 4.5%، والحضور والانتظام اتحسنوا، والتحسّن في الحضور كان واضح في المدرسة الأقل دخلًا اقتصاديًا.',
      grounded: true,
      source: { title: 'Sleepmore in Seattle: Later school start times are associated with more sleep and better performance in high school students', url: 'https://www.science.org/doi/10.1126/sciadv.aau6200' }
    },
    {
      claim: 'المواصلات الطويلة والانتظار قبل المدرسة بيقصّوا الوقت المتاح للنوم عند طلاب الثانوي في مصر.',
      grounded: false,
      source: null,
      note: 'مفيش مصدر مؤكد للجملة دي في نتائج البحث. اعتبرها سؤال تبحث فيه، أو شيلها من البحث لحد ما تلاقي مصدر.'
    }
  ],
  sources: [
    { title: 'Recommended Amount of Sleep for Pediatric Populations: A Consensus Statement of the American Academy of Sleep Medicine', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4877308/' },
    { title: 'School Start Times for Middle School and High School Students — United States, 2011–12 School Year (CDC MMWR)', url: 'https://www.cdc.gov/mmwr/preview/mmwrhtml/mm6430a1.htm' },
    { title: 'Sleepmore in Seattle: Later school start times are associated with more sleep and better performance in high school students', url: 'https://www.science.org/doi/10.1126/sciadv.aau6200' }
  ],
  notices: ['دي نتيجة عيّنة محفوظة للعرض. لما المفتاح يتركّب، النتيجة بتيجي من البحث الحقيقي بنفس الشكل بالظبط.']
};
