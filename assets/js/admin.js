/* ==========================================================================
   Portfolio Admin — Profile & JSON Manager
   ========================================================================== */

(() => {
  'use strict';

  const DATA_URL = './data/portfolio.json';
  const DRAFT_STORAGE_KEY = 'portfolio_admin_draft';

  const SECTION_META = [
    { key: 'hero', label: 'Hero & Terminal', desc: 'Top banner, intro, CTAs, and developer terminal' },
    { key: 'about', label: 'About', desc: 'Bio paragraphs and focus areas' },
    { key: 'about.personalProfile', label: 'About: Personal Profile', desc: 'Height, blood group & bio-data card/modal' },
    { key: 'projectsSection', label: 'Projects', desc: 'Filterable & paginated project showcase' },
    { key: 'skillsSection', label: 'Skills & Ecosystem', desc: 'Technical skill cards and stack flow' },
    { key: 'experienceSection', label: 'Experience', desc: 'Career & internship timeline' },
    { key: 'educationSection', label: 'Education', desc: 'Academic qualifications and exam results' },
    { key: 'certificationsSection', label: 'Certifications', desc: 'Paginated professional certifications' },
    { key: 'beyondSoftwareSection', label: 'Beyond Software & Tools', desc: 'Hardware, Git/dev tools, and production tools' },
    { key: 'creativeSection', label: 'Creative Lab', desc: 'Photography, graphic design, UI, and video gallery' },
    { key: 'githubSection', label: 'GitHub Activity', desc: 'Live GitHub stats and contribution graph' },
    { key: 'softSkillsSection', label: 'Professional Traits', desc: 'Soft skills and work ethic cards' },
    { key: 'contactSection', label: 'Contact', desc: 'Contact details and message form' }
  ];

  const TONES = ['cyan', 'blue', 'violet', 'emerald', 'amber', 'pink', 'slate'];

  const state = {
    data: null,
    dirty: false,
    fileHandle: null,
    activeTab: 'visibility'
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(val) {
    return String(val ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function icon(name) {
    return `<i data-lucide="${esc(name)}" aria-hidden="true"></i>`;
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 3000);
  }

  function setStatus(text) {
    const badge = $('#admin-status-badge');
    if (badge) badge.textContent = text;
  }

  function markDirty(isDirty = true) {
    state.dirty = isDirty;
    if (state.data && isDirty) {
      state.data.lastUpdated = new Date().toISOString().slice(0, 10);
    }
    if (isDirty) {
      setStatus('UNSAVED CHANGES');
    } else if (state.fileHandle) {
      setStatus(`LINKED: ${state.fileHandle.name.toUpperCase()}`);
    } else {
      setStatus('READY');
    }
  }

  function getByPath(obj, path) {
    return path.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), obj);
  }

  function setByPath(obj, path, value) {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      const k = parts[i];
      if (cur[k] == null || typeof cur[k] !== 'object') {
        cur[k] = /^\d+$/.test(parts[i + 1]) ? [] : {};
      }
      cur = cur[k];
    }
    cur[parts[parts.length - 1]] = value;
  }

  function toneOptions(selected) {
    return TONES.map((t) => `<option value="${t}" ${t === selected ? 'selected' : ''}>${t}</option>`).join('');
  }

  function field(label, path, value, type = 'text', extra = '') {
    const val = value ?? '';
    if (type === 'textarea') {
      return `
        <div class="field-group">
          <label>${esc(label)}</label>
          <textarea data-bind="${esc(path)}" ${extra}>${esc(val)}</textarea>
        </div>`;
    }
    if (type === 'csv') {
      const str = Array.isArray(val) ? val.join(', ') : val;
      return `
        <div class="field-group">
          <label>${esc(label)} <span class="mono-muted">(comma-separated)</span></label>
          <input type="text" data-bind="${esc(path)}" data-type="csv" value="${esc(str)}" ${extra} />
        </div>`;
    }
    if (type === 'lines') {
      const str = Array.isArray(val) ? val.join('\n') : val;
      return `
        <div class="field-group">
          <label>${esc(label)} <span class="mono-muted">(one per line)</span></label>
          <textarea data-bind="${esc(path)}" data-type="lines" ${extra}>${esc(str)}</textarea>
        </div>`;
    }
    return `
      <div class="field-group">
        <label>${esc(label)}</label>
        <input type="${esc(type)}" data-bind="${esc(path)}" data-type="${esc(type)}" value="${esc(val)}" ${extra} />
      </div>`;
  }

  /* ---------------- Panel Renderers ---------------- */
  function renderVisibilityPanel() {
    const panel = $('#panel-visibility');
    if (!panel || !state.data) return;

    const cards = SECTION_META.map((sec) => {
      const sectionObj = getByPath(state.data, sec.key) || {};
      const enabled = sectionObj.enabled !== false;
      return `
        <label class="visibility-item">
          <div class="visibility-meta">
            <span class="visibility-name">${esc(sec.label)}</span>
            <span class="visibility-key">${esc(sec.desc)}</span>
          </div>
          <input
            type="checkbox"
            switch
            class="admin-switch"
            data-section-toggle="${esc(sec.key)}"
            ${enabled ? 'checked' : ''}
            aria-label="Toggle ${esc(sec.label)} visibility"
          />
        </label>`;
    }).join('');

    panel.innerHTML = `
      <div class="surface-card admin-card">
        <div class="admin-card-head">
          <div>
            <h2>Section Visibility</h2>
            <p class="admin-card-sub">Turn any portfolio section ON or OFF. Navigation links update automatically.</p>
          </div>
          <div class="repeater-actions">
            <button type="button" class="btn btn-outline btn-sm" id="btn-enable-all">Enable All</button>
          </div>
        </div>
        <div class="visibility-grid">${cards}</div>
      </div>`;
  }

  function renderProfilePanel() {
    const panel = $('#panel-profile');
    const d = state.data;
    if (!panel || !d) return;

    const socialsHtml = (d.hero?.socials || []).map((s, i) => `
      <div class="repeater-item">
        <div class="repeater-item-head">
          <span class="repeater-item-title">${esc(s.label || 'Social Link')}</span>
          <button type="button" class="btn btn-ghost btn-sm btn-danger-ghost" data-remove="hero.socials" data-index="${i}">${icon('trash-2')}</button>
        </div>
        <div class="admin-row-3">
          ${field('Label', `hero.socials.${i}.label`, s.label)}
          ${field('URL', `hero.socials.${i}.url`, s.url, 'url')}
          ${field('Lucide Icon', `hero.socials.${i}.icon`, s.icon)}
        </div>
      </div>`).join('');

    panel.innerHTML = `
      <div class="surface-card admin-card">
        <div class="admin-card-head"><h2>Brand &amp; Site Metadata</h2></div>
        <div class="admin-row-3">
          ${field('Brand Name', 'brand.name', d.brand?.name)}
          ${field('Brand Subtitle', 'brand.subtitle', d.brand?.subtitle)}
          ${field('Avatar / Logo Path', 'brand.logo', d.brand?.logo)}
        </div>
        <div class="admin-row-2">
          ${field('Page Title', 'meta.title', d.meta?.title)}
          ${field('Author', 'meta.author', d.meta?.author)}
        </div>
        ${field('Meta Description', 'meta.description', d.meta?.description, 'textarea')}
      </div>

      <div class="surface-card admin-card">
        <div class="admin-card-head"><h2>Hero Section</h2></div>
        <div class="admin-row-3">
          ${field('Availability Badge', 'hero.badge', d.hero?.badge)}
          ${field('Greeting', 'hero.greeting', d.hero?.greeting)}
          ${field('Full Name', 'hero.name', d.hero?.name)}
        </div>
        ${field('Roles', 'hero.roles', d.hero?.roles, 'csv')}
        ${field('Summary', 'hero.summary', d.hero?.summary, 'textarea')}
        <div class="admin-row-2">
          ${field('Primary CTA Label', 'hero.primaryCta.label', d.hero?.primaryCta?.label)}
          ${field('Secondary CTA Label', 'hero.secondaryCta.label', d.hero?.secondaryCta?.label)}
        </div>
        <div class="admin-row-2">
          ${field('Terminal Host', 'hero.terminal.host', d.hero?.terminal?.host)}
          ${field('Terminal Prompt', 'hero.terminal.prompt', d.hero?.terminal?.prompt)}
        </div>
        ${field('Terminal Typing Commands', 'hero.terminal.typingPhrases', d.hero?.terminal?.typingPhrases, 'lines')}
      </div>

      <div class="surface-card admin-card">
        <div class="admin-card-head">
          <h2>Social Links</h2>
          <button type="button" class="btn btn-outline btn-sm" data-add="hero.socials">${icon('plus')}<span>Add Social</span></button>
        </div>
        <div class="repeater-list">${socialsHtml}</div>
      </div>`;
  }

  function renderAboutPanel() {
    const panel = $('#panel-about');
    const a = state.data?.about;
    if (!panel || !a) return;

    const profile = a.personalProfile || { enabled: true, title: 'Personal Profile', subtitle: '', items: [] };
    const profileItemsHtml = (profile.items || []).map((item, i) => `
      <div class="repeater-item">
        <div class="repeater-item-head">
          <span class="repeater-item-title">${i + 1}. ${esc(item.label || 'Detail')}</span>
          <div class="repeater-actions">
            <button type="button" class="btn btn-ghost btn-sm" data-move="about.personalProfile.items" data-dir="-1" data-index="${i}">${icon('arrow-up')}</button>
            <button type="button" class="btn btn-ghost btn-sm" data-move="about.personalProfile.items" data-dir="1" data-index="${i}">${icon('arrow-down')}</button>
            <button type="button" class="btn btn-ghost btn-sm btn-danger-ghost" data-remove="about.personalProfile.items" data-index="${i}">${icon('trash-2')}</button>
          </div>
        </div>
        <div class="admin-row-3">
          ${field('Label (e.g. Height, Blood Group)', `about.personalProfile.items.${i}.label`, item.label)}
          ${field('Value', `about.personalProfile.items.${i}.value`, item.value)}
          <div class="field-group">
            <label>Tone</label>
            <select data-bind="about.personalProfile.items.${i}.tone">${toneOptions(item.tone)}</select>
          </div>
        </div>
        ${field('Lucide Icon (e.g. ruler, droplet, user, calendar)', `about.personalProfile.items.${i}.icon`, item.icon)}
      </div>`).join('');

    panel.innerHTML = `
      <div class="surface-card admin-card">
        <div class="admin-card-head"><h2>About Section</h2></div>
        <div class="admin-row-2">
          ${field('Section Title', 'about.title', a.title)}
          ${field('Headline', 'about.headline', a.headline)}
        </div>
        ${field('Bio Paragraphs', 'about.paragraphs', a.paragraphs, 'lines')}
      </div>

      <div class="surface-card admin-card">
        <div class="admin-card-head">
          <div>
            <h2>Personal Profile &amp; Bio Data</h2>
            <p class="admin-card-sub">Displayed via the arrow button in About. Toggle visibility here or in Visibility tab.</p>
          </div>
          <div class="repeater-actions">
            <label class="visibility-item" style="padding:0.45rem 0.75rem;gap:0.6rem">
              <span class="visibility-name" style="font-size:0.82rem">Visible</span>
              <input type="checkbox" switch class="admin-switch" data-bind="about.personalProfile.enabled" data-type="boolean" ${profile.enabled !== false ? 'checked' : ''} />
            </label>
            <button type="button" class="btn btn-primary btn-sm" data-add="about.personalProfile.items">${icon('plus')}<span>Add Detail</span></button>
          </div>
        </div>
        <div class="admin-row-2">
          ${field('Card Title', 'about.personalProfile.title', profile.title)}
          ${field('Subtitle', 'about.personalProfile.subtitle', profile.subtitle)}
        </div>
        <div class="repeater-list">${profileItemsHtml}</div>
      </div>`;
  }

  function renderProjectsPanel() {
    const panel = $('#panel-projects');
    const sec = state.data?.projectsSection;
    if (!panel || !sec) return;

    const cats = sec.categories || [];
    const itemsHtml = (sec.items || []).map((p, i) => {
      const catOpts = cats
        .filter((c) => c.id !== 'all')
        .map((c) => `<option value="${esc(c.id)}" ${c.id === p.category ? 'selected' : ''}>${esc(c.label)}</option>`)
        .join('');
      const primaryLink = (p.links || [])[0] || { label: '', url: '', icon: 'external-link', variant: 'primary' };
      return `
        <div class="repeater-item">
          <div class="repeater-item-head">
            <span class="repeater-item-title">${i + 1}. ${esc(p.title || 'Untitled Project')}</span>
            <div class="repeater-actions">
              <button type="button" class="btn btn-ghost btn-sm" data-move="projectsSection.items" data-dir="-1" data-index="${i}" title="Move up">${icon('arrow-up')}</button>
              <button type="button" class="btn btn-ghost btn-sm" data-move="projectsSection.items" data-dir="1" data-index="${i}" title="Move down">${icon('arrow-down')}</button>
              <button type="button" class="btn btn-ghost btn-sm btn-danger-ghost" data-remove="projectsSection.items" data-index="${i}" title="Delete">${icon('trash-2')}</button>
            </div>
          </div>
          <div class="admin-row-3">
            ${field('Title', `projectsSection.items.${i}.title`, p.title)}
            ${field('Subtitle', `projectsSection.items.${i}.subtitle`, p.subtitle)}
            <div class="field-group">
              <label>Category</label>
              <select data-bind="projectsSection.items.${i}.category">${catOpts}</select>
            </div>
          </div>
          <div class="admin-row-3">
            ${field('Status Badge', `projectsSection.items.${i}.status`, p.status)}
            <div class="field-group">
              <label>Status Tone</label>
              <select data-bind="projectsSection.items.${i}.statusTone">${toneOptions(p.statusTone)}</select>
            </div>
            ${field('Year', `projectsSection.items.${i}.year`, p.year)}
          </div>
          <div class="admin-row-2">
            ${field('Image Path', `projectsSection.items.${i}.image`, p.image)}
            ${field('Tech Stack', `projectsSection.items.${i}.tech`, p.tech, 'csv')}
          </div>
          ${field('Short Summary', `projectsSection.items.${i}.summary`, p.summary, 'textarea')}
          ${field('Full Description', `projectsSection.items.${i}.description`, p.description, 'textarea')}
          ${field('Highlights', `projectsSection.items.${i}.highlights`, p.highlights, 'lines')}
          <div class="admin-row-2">
            ${field('Primary Link Label', `projectsSection.items.${i}.links.0.label`, primaryLink.label)}
            ${field('Primary Link URL', `projectsSection.items.${i}.links.0.url`, primaryLink.url, 'url')}
          </div>
        </div>`;
    }).join('');

    panel.innerHTML = `
      <div class="surface-card admin-card">
        <div class="admin-card-head">
          <div>
            <h2>Projects Settings &amp; Pagination</h2>
            <p class="admin-card-sub">Control how many projects appear per page and manage your project list.</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-add="projectsSection.items">${icon('plus')}<span>Add Project</span></button>
        </div>
        <div class="admin-row-3">
          ${field('Section Title', 'projectsSection.title', sec.title)}
          ${field('Items Per Page', 'projectsSection.pageSize', sec.pageSize ?? 6, 'number', 'min="1" max="50"')}
          ${field('Subtitle', 'projectsSection.subtitle', sec.subtitle)}
        </div>
        <div class="repeater-list">${itemsHtml}</div>
      </div>`;
  }

  function renderCertsPanel() {
    const panel = $('#panel-certs');
    const sec = state.data?.certificationsSection;
    if (!panel || !sec) return;

    const itemsHtml = (sec.items || []).map((c, i) => `
      <div class="repeater-item">
        <div class="repeater-item-head">
          <span class="repeater-item-title">${i + 1}. ${esc(c.title || 'Certification')}</span>
          <div class="repeater-actions">
            <button type="button" class="btn btn-ghost btn-sm" data-move="certificationsSection.items" data-dir="-1" data-index="${i}">${icon('arrow-up')}</button>
            <button type="button" class="btn btn-ghost btn-sm" data-move="certificationsSection.items" data-dir="1" data-index="${i}">${icon('arrow-down')}</button>
            <button type="button" class="btn btn-ghost btn-sm btn-danger-ghost" data-remove="certificationsSection.items" data-index="${i}">${icon('trash-2')}</button>
          </div>
        </div>
        <div class="admin-row-2">
          ${field('Title', `certificationsSection.items.${i}.title`, c.title)}
          ${field('Issuer', `certificationsSection.items.${i}.issuer`, c.issuer)}
        </div>
        <div class="admin-row-2">
          ${field('Status', `certificationsSection.items.${i}.status`, c.status)}
          <div class="field-group">
            <label>Badge Tone</label>
            <select data-bind="certificationsSection.items.${i}.statusTone">${toneOptions(c.statusTone)}</select>
          </div>
        </div>
      </div>`).join('');

    panel.innerHTML = `
      <div class="surface-card admin-card">
        <div class="admin-card-head">
          <div>
            <h2>Professional Certifications</h2>
            <p class="admin-card-sub">Paginated automatically when items exceed page size.</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-add="certificationsSection.items">${icon('plus')}<span>Add Certification</span></button>
        </div>
        <div class="admin-row-2">
          ${field('Section Title', 'certificationsSection.title', sec.title)}
          ${field('Items Per Page', 'certificationsSection.pageSize', sec.pageSize ?? 4, 'number', 'min="1" max="50"')}
        </div>
        <div class="repeater-list">${itemsHtml}</div>
      </div>`;
  }

  function renderToolsGroup(title, path, list) {
    const rows = (list || []).map((t, i) => `
      <div class="repeater-item">
        <div class="repeater-item-head">
          <span class="repeater-item-title">${esc(t.name || 'Tool')}</span>
          <button type="button" class="btn btn-ghost btn-sm btn-danger-ghost" data-remove="${esc(path)}" data-index="${i}">${icon('trash-2')}</button>
        </div>
        <div class="admin-row-3">
          ${field('Name', `${path}.${i}.name`, t.name)}
          ${field('Role / Description', `${path}.${i}.role`, t.role)}
          <div class="field-group">
            <label>Tone</label>
            <select data-bind="${esc(path)}.${i}.tone">${toneOptions(t.tone)}</select>
          </div>
        </div>
      </div>`).join('');

    return `
      <div class="surface-card admin-card">
        <div class="admin-card-head">
          <h2>${esc(title)}</h2>
          <button type="button" class="btn btn-outline btn-sm" data-add="${esc(path)}">${icon('plus')}<span>Add Tool</span></button>
        </div>
        <div class="repeater-list">${rows}</div>
      </div>`;
  }

  function renderSkillsPanel() {
    const panel = $('#panel-skills');
    const skills = state.data?.skillsSection;
    const beyond = state.data?.beyondSoftwareSection;
    if (!panel || !skills || !beyond) return;

    const groupsHtml = (skills.groups || []).map((g, i) => `
      <div class="repeater-item">
        <div class="repeater-item-head">
          <span class="repeater-item-title">${esc(g.title || 'Skill Group')}</span>
          <button type="button" class="btn btn-ghost btn-sm btn-danger-ghost" data-remove="skillsSection.groups" data-index="${i}">${icon('trash-2')}</button>
        </div>
        <div class="admin-row-3">
          ${field('Group Title', `skillsSection.groups.${i}.title`, g.title)}
          ${field('Lucide Icon', `skillsSection.groups.${i}.icon`, g.icon)}
          <div class="field-group">
            <label>Tone</label>
            <select data-bind="skillsSection.groups.${i}.tone">${toneOptions(g.tone)}</select>
          </div>
        </div>
        ${field('Skills', `skillsSection.groups.${i}.skills`, g.skills, 'csv')}
      </div>`).join('');

    panel.innerHTML = `
      <div class="surface-card admin-card">
        <div class="admin-card-head">
          <h2>Technical Skills</h2>
          <button type="button" class="btn btn-outline btn-sm" data-add="skillsSection.groups">${icon('plus')}<span>Add Group</span></button>
        </div>
        <div class="repeater-list">${groupsHtml}</div>
      </div>

      <div class="surface-card admin-card">
        <div class="admin-card-head"><h2>Beyond Software Overview</h2></div>
        <div class="admin-row-2">
          ${field('Section Title', 'beyondSoftwareSection.title', beyond.title)}
          ${field('Subtitle', 'beyondSoftwareSection.subtitle', beyond.subtitle)}
        </div>
        ${field('Description', 'beyondSoftwareSection.description', beyond.description, 'textarea')}
      </div>

      ${renderToolsGroup('Hardware & Embedded Tools', 'beyondSoftwareSection.hardwareTools', beyond.hardwareTools)}
      ${renderToolsGroup('Development & Version Control Tools (Git, IDEs, etc.)', 'beyondSoftwareSection.devTools', beyond.devTools)}
      ${renderToolsGroup('Production & Content Tools', 'beyondSoftwareSection.creativeTools', beyond.creativeTools)}
    `;
  }

  function renderExpEduPanel() {
    const panel = $('#panel-exp-edu');
    const exp = state.data?.experienceSection;
    const edu = state.data?.educationSection;
    if (!panel || !exp || !edu) return;

    const expHtml = (exp.items || []).map((item, i) => `
      <div class="repeater-item">
        <div class="repeater-item-head">
          <span class="repeater-item-title">${esc(item.role || 'Role')}</span>
          <button type="button" class="btn btn-ghost btn-sm btn-danger-ghost" data-remove="experienceSection.items" data-index="${i}">${icon('trash-2')}</button>
        </div>
        <div class="admin-row-3">
          ${field('Role', `experienceSection.items.${i}.role`, item.role)}
          ${field('Company', `experienceSection.items.${i}.company`, item.company)}
          ${field('Period', `experienceSection.items.${i}.period`, item.period)}
        </div>
        <div class="admin-row-2">
          ${field('Location', `experienceSection.items.${i}.location`, item.location)}
          <div class="field-group">
            <label>Tone</label>
            <select data-bind="experienceSection.items.${i}.tone">${toneOptions(item.tone)}</select>
          </div>
        </div>
        ${field('Summary', `experienceSection.items.${i}.summary`, item.summary, 'textarea')}
      </div>`).join('');

    const eduHtml = (edu.items || []).map((item, i) => {
      const resultsHtml = (item.results || []).map((r, rIdx) => `
        <div class="admin-row-3" style="align-items:end;padding-top:0.45rem;border-top:1px dashed var(--border)">
          ${field('Subject', `educationSection.items.${i}.results.${rIdx}.subject`, r.subject)}
          ${field('Grade / Status', `educationSection.items.${i}.results.${rIdx}.grade`, r.grade)}
          <div style="display:flex;gap:0.4rem;align-items:end">
            <div class="field-group" style="flex:1">
              <label>Tone</label>
              <select data-bind="educationSection.items.${i}.results.${rIdx}.tone">
                ${['success', 'cyan', 'info', 'pending', 'danger', 'emerald', 'amber'].map((t) => `<option value="${t}" ${t === r.tone ? 'selected' : ''}>${t}</option>`).join('')}
              </select>
            </div>
            <button type="button" class="btn btn-ghost btn-sm btn-danger-ghost" data-remove="educationSection.items.${i}.results" data-index="${rIdx}" title="Remove result">${icon('trash-2')}</button>
          </div>
        </div>`).join('');

      return `
        <div class="repeater-item">
          <div class="repeater-item-head">
            <span class="repeater-item-title">${esc(item.title || 'Education')}</span>
            <button type="button" class="btn btn-ghost btn-sm btn-danger-ghost" data-remove="educationSection.items" data-index="${i}">${icon('trash-2')}</button>
          </div>
          <div class="admin-row-3">
            ${field('Title', `educationSection.items.${i}.title`, item.title)}
            ${field('Institution', `educationSection.items.${i}.institution`, item.institution)}
            ${field('Badge / Year', `educationSection.items.${i}.badge`, item.badge)}
          </div>
          <div class="admin-row-2">
            ${field('Meta (Index / Status)', `educationSection.items.${i}.meta`, item.meta)}
            <div class="field-group">
              <label>Badge Tone</label>
              <select data-bind="educationSection.items.${i}.badgeTone">${toneOptions(item.badgeTone)}</select>
            </div>
          </div>
          ${field('Summary', `educationSection.items.${i}.summary`, item.summary, 'textarea')}
          <div style="margin-top:0.35rem">
            <div class="repeater-item-head" style="margin-bottom:0.45rem">
              <span class="mono-muted" style="font-size:0.78rem">Examination Results (${(item.results || []).length})</span>
              <button type="button" class="btn btn-outline btn-sm" data-add="educationSection.items.${i}.results">${icon('plus')}<span>Add Result</span></button>
            </div>
            <div class="repeater-list">${resultsHtml}</div>
          </div>
        </div>`;
    }).join('');

    panel.innerHTML = `
      <div class="surface-card admin-card">
        <div class="admin-card-head">
          <h2>Experience</h2>
          <button type="button" class="btn btn-outline btn-sm" data-add="experienceSection.items">${icon('plus')}<span>Add Experience</span></button>
        </div>
        <div class="repeater-list">${expHtml}</div>
      </div>

      <div class="surface-card admin-card">
        <div class="admin-card-head">
          <h2>Education</h2>
          <button type="button" class="btn btn-outline btn-sm" data-add="educationSection.items">${icon('plus')}<span>Add Education</span></button>
        </div>
        <div class="repeater-list">${eduHtml}</div>
      </div>`;
  }

  function renderGithubContactPanel() {
    const panel = $('#panel-github-contact');
    const gh = state.data?.githubSection;
    const contact = state.data?.contactSection;
    const footer = state.data?.footer;
    if (!panel || !gh || !contact || !footer) return;

    panel.innerHTML = `
      <div class="surface-card admin-card">
        <div class="admin-card-head">
          <div>
            <h2>GitHub Profile Sync</h2>
            <p class="admin-card-sub">Automatically syncs public repos, followers, and top languages from GitHub.</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-sync-github-now">
            ${icon('refresh-cw')}
            <span>Sync from GitHub Now</span>
          </button>
        </div>
        <div class="admin-row-3">
          ${field('GitHub Username', 'githubSection.username', gh.username)}
          ${field('Profile URL', 'githubSection.profileUrl', gh.profileUrl, 'url')}
          <label class="visibility-item" style="align-self:end">
            <div class="visibility-meta">
              <span class="visibility-name">Auto-Sync Live</span>
              <span class="visibility-key">Fetch live GitHub stats on page load</span>
            </div>
            <input type="checkbox" switch class="admin-switch" data-bind="githubSection.autoSync" data-type="boolean" ${gh.autoSync !== false ? 'checked' : ''} />
          </label>
        </div>
        ${field('Activity Graph URL', 'githubSection.activityGraphUrl', gh.activityGraphUrl, 'url')}
      </div>

      <div class="surface-card admin-card">
        <div class="admin-card-head"><h2>Contact &amp; Footer</h2></div>
        <div class="admin-row-3">
          ${field('Email', 'contactSection.email', contact.email, 'email')}
          ${field('Phones', 'contactSection.phones', contact.phones, 'csv')}
          ${field('Location', 'contactSection.location', contact.location)}
        </div>
        <div class="admin-row-2">
          ${field('Form Endpoint (Formspree/Web3Forms)', 'contactSection.formEndpoint', contact.formEndpoint, 'url')}
          ${field('Form Note', 'contactSection.formNote', contact.formNote)}
        </div>
        <div class="admin-row-2">
          ${field('Footer Tagline', 'footer.tagline', footer.tagline)}
          ${field('Copyright', 'footer.copyright', footer.copyright)}
        </div>
      </div>`;
  }

  function renderRawPanel() {
    const panel = $('#panel-raw');
    if (!panel || !state.data) return;
    panel.innerHTML = `
      <div class="surface-card admin-card">
        <div class="admin-card-head">
          <div>
            <h2>Raw JSON Editor</h2>
            <span id="raw-json-status" class="raw-status ok">Valid JSON</span>
          </div>
          <div class="repeater-actions">
            <button type="button" class="btn btn-outline btn-sm" id="btn-raw-format">Format</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-raw-apply">Apply Changes</button>
          </div>
        </div>
        <textarea id="raw-json-editor" class="raw-json-textarea" spellcheck="false">${esc(JSON.stringify(state.data, null, 2))}</textarea>
      </div>`;
  }

  function renderActivePanel() {
    const map = {
      visibility: renderVisibilityPanel,
      profile: renderProfilePanel,
      about: renderAboutPanel,
      projects: renderProjectsPanel,
      certs: renderCertsPanel,
      skills: renderSkillsPanel,
      'exp-edu': renderExpEduPanel,
      'github-contact': renderGithubContactPanel,
      raw: renderRawPanel
    };
    const fn = map[state.activeTab];
    if (fn) fn();
    refreshIcons();
  }

  function switchTab(tabId) {
    state.activeTab = tabId;
    $$('.admin-tab').forEach((tab) => {
      const selected = tab.id === `tab-${tabId}`;
      tab.setAttribute('aria-selected', selected ? 'true' : 'false');
    });
    $$('.admin-panel').forEach((panel) => {
      panel.hidden = panel.id !== `panel-${tabId}`;
    });
    renderActivePanel();
  }

  /* ---------------- Actions ---------------- */
  async function syncGithubNow() {
    const username = state.data?.githubSection?.username?.trim();
    if (!username) {
      showToast('Enter a GitHub username first.');
      return;
    }
    try {
      const res = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}`);
      if (!res.ok) throw new Error(`GitHub API HTTP ${res.status}`);
      const profile = await res.json();

      let topLangs = 'Web · IoT · Python';
      try {
        const reposRes = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=updated`);
        if (reposRes.ok) {
          const repos = await reposRes.json();
          const counts = {};
          repos.forEach((r) => {
            if (r.language) counts[r.language] = (counts[r.language] || 0) + 1;
          });
          const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([l]) => l);
          if (top.length) topLangs = top.join(' · ');
        }
      } catch {
        // Ignore repo error
      }

      state.data.githubSection.profileUrl = profile.html_url || state.data.githubSection.profileUrl;
      state.data.githubSection.stats = [
        { label: 'Public Repos', value: String(profile.public_repos ?? 0) },
        { label: 'Followers', value: String(profile.followers ?? 0) },
        { label: 'Following', value: String(profile.following ?? 0) },
        { label: 'Top Languages', value: topLangs }
      ];

      (state.data.about?.highlights || []).forEach((h) => {
        if (h.syncGithubRepos) {
          h.metric = String(profile.public_repos ?? h.metric);
        }
      });

      markDirty(true);
      renderActivePanel();
      showToast(`Synced @${username}: ${profile.public_repos} repos, ${profile.followers} followers`);
    } catch (err) {
      showToast(`GitHub sync failed: ${err.message}`);
    }
  }

  function downloadJson() {
    if (!state.data) return;
    const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'portfolio.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded portfolio.json');
  }

  async function openLocalJson() {
    if ('showOpenFilePicker' in window) {
      try {
        const [handle] = await window.showOpenFilePicker({
          types: [{ description: 'JSON files', accept: { 'application/json': ['.json'] } }]
        });
        const file = await handle.getFile();
        const parsed = JSON.parse(await file.text());
        state.fileHandle = handle;
        state.data = parsed;
        markDirty(false);
        renderActivePanel();
        showToast(`Opened ${file.name} (direct save enabled)`);
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    $('#fallback-file-input')?.click();
  }

  async function saveLocalJson() {
    if (!state.data) return;
    const content = JSON.stringify(state.data, null, 2) + '\n';

    if (state.fileHandle) {
      try {
        const writable = await state.fileHandle.createWritable();
        await writable.write(content);
        await writable.close();
        markDirty(false);
        showToast(`Saved directly to ${state.fileHandle.name}`);
        return;
      } catch (err) {
        showToast(`Direct write failed (${err.message}). Trying Save As...`);
      }
    }

    if ('showSaveFilePicker' in window) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: 'portfolio.json',
          types: [{ description: 'JSON files', accept: { 'application/json': ['.json'] } }]
        });
        const writable = await handle.createWritable();
        await writable.write(content);
        await writable.close();
        state.fileHandle = handle;
        markDirty(false);
        showToast(`Saved to ${handle.name}`);
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }

    downloadJson();
  }

  async function pushToGithub(e) {
    e.preventDefault();
    const repo = $('#gh-repo')?.value.trim();
    const branch = $('#gh-branch')?.value.trim() || 'main';
    const path = $('#gh-path')?.value.trim() || 'data/portfolio.json';
    const token = $('#gh-token')?.value.trim();
    const message = $('#gh-commit-msg')?.value.trim() || 'Update portfolio.json via Admin';
    const submitBtn = $('#gh-push-submit');

    if (!repo || !token || !state.data) return;
    submitBtn.disabled = true;

    try {
      const apiUrl = `https://api.github.com/repos/${repo}/contents/${path}?ref=${encodeURIComponent(branch)}`;
      let sha;
      const getRes = await fetch(apiUrl, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' }
      });
      if (getRes.ok) {
        const existing = await getRes.json();
        sha = existing.sha;
      }

      const jsonText = JSON.stringify(state.data, null, 2) + '\n';
      const bytes = new TextEncoder().encode(jsonText);
      let binary = '';
      bytes.forEach((b) => { binary += String.fromCharCode(b); });
      const content = btoa(binary);

      const putRes = await fetch(`https://api.github.com/repos/${repo}/contents/${path}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ message, content, branch, ...(sha ? { sha } : {}) })
      });

      if (!putRes.ok) {
        const errBody = await putRes.json().catch(() => ({}));
        throw new Error(errBody.message || `HTTP ${putRes.status}`);
      }

      $('#github-push-modal')?.close();
      markDirty(false);
      setStatus('PUSHED TO GITHUB');
      showToast('Committed portfolio.json to GitHub!');
    } catch (err) {
      showToast(`GitHub push failed: ${err.message}`);
    } finally {
      submitBtn.disabled = false;
    }
  }

  /* ---------------- Event Wiring ---------------- */
  function createBlankItem(path) {
    if (path === 'projectsSection.items') {
      return {
        id: `project-${Date.now()}`,
        title: 'New Project',
        subtitle: '',
        category: 'fullstack',
        featured: true,
        status: 'Completed',
        statusTone: 'emerald',
        year: String(new Date().getFullYear()),
        image: 'images/placeholder.png',
        summary: '',
        description: '',
        highlights: [],
        tech: [],
        links: [{ label: 'Repository', url: 'https://github.com/devshehan6', icon: 'github', variant: 'primary' }]
      };
    }
    if (path === 'certificationsSection.items') {
      return { status: 'Completed', statusTone: 'emerald', title: 'New Certification', issuer: 'Issuer' };
    }
    if (path === 'hero.socials') {
      return { label: 'Website', url: 'https://', icon: 'globe', external: true };
    }
    if (path === 'about.personalProfile.items') {
      return { label: 'New Detail', value: '', icon: 'info', tone: 'cyan' };
    }
    if (path.endsWith('.results')) {
      return { subject: 'Subject Name', grade: 'A Pass', tone: 'success' };
    }
    if (path.endsWith('Tools')) {
      return { name: 'New Tool', role: 'Tool purpose', tone: 'cyan' };
    }
    if (path === 'skillsSection.groups') {
      return { title: 'New Skill Group', icon: 'code-2', tone: 'cyan', skills: [] };
    }
    if (path === 'experienceSection.items') {
      return { period: '2026', role: 'Role', company: 'Company', location: 'Location', tone: 'cyan', summary: '' };
    }
    if (path === 'educationSection.items') {
      return { id: `edu-${Date.now()}`, badge: '2026', badgeTone: 'cyan', title: 'Qualification', institution: 'Institution', summary: '', results: [] };
    }
    return {};
  }

  function bindEvents() {
    $$('.admin-tab').forEach((tab) => {
      tab.addEventListener('click', () => switchTab(tab.id.replace('tab-', '')));
    });

    document.addEventListener('change', (e) => {
      if (!state.data) return;

      const secKey = e.target.dataset.sectionToggle;
      if (secKey) {
        setByPath(state.data, `${secKey}.enabled`, e.target.checked);
        markDirty(true);
        return;
      }

      const bindPath = e.target.dataset.bind;
      if (bindPath) {
        const type = e.target.dataset.type;
        let val;
        if (type === 'boolean') val = e.target.checked;
        else if (type === 'number') val = Math.max(1, Number(e.target.value) || 1);
        else if (type === 'csv') val = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
        else if (type === 'lines') val = e.target.value.split('\n').map((s) => s.trim()).filter(Boolean);
        else val = e.target.value;

        setByPath(state.data, bindPath, val);
        markDirty(true);
      }
    });

    document.addEventListener('click', (e) => {
      const closeBtn = e.target.closest('[data-close-dialog]');
      if (closeBtn) document.getElementById(closeBtn.dataset.closeDialog)?.close();

      if (e.target.closest('#btn-enable-all')) {
        SECTION_META.forEach((s) => {
          setByPath(state.data, `${s.key}.enabled`, true);
        });
        markDirty(true);
        renderActivePanel();
        showToast('All sections enabled');
      }

      const addBtn = e.target.closest('[data-add]');
      if (addBtn) {
        const path = addBtn.dataset.add;
        let arr = getByPath(state.data, path);
        if (!Array.isArray(arr)) {
          arr = [];
          setByPath(state.data, path, arr);
        }
        arr.push(createBlankItem(path));
        markDirty(true);
        renderActivePanel();
      }

      const removeBtn = e.target.closest('[data-remove]');
      if (removeBtn) {
        const arr = getByPath(state.data, removeBtn.dataset.remove);
        const idx = Number(removeBtn.dataset.index);
        if (Array.isArray(arr)) {
          arr.splice(idx, 1);
          markDirty(true);
          renderActivePanel();
        }
      }

      const moveBtn = e.target.closest('[data-move]');
      if (moveBtn) {
        const arr = getByPath(state.data, moveBtn.dataset.move);
        const idx = Number(moveBtn.dataset.index);
        const dir = Number(moveBtn.dataset.dir);
        const target = idx + dir;
        if (Array.isArray(arr) && target >= 0 && target < arr.length) {
          [arr[idx], arr[target]] = [arr[target], arr[idx]];
          markDirty(true);
          renderActivePanel();
        }
      }

      if (e.target.closest('#btn-sync-github-now')) syncGithubNow();

      if (e.target.closest('#btn-raw-format')) {
        const ta = $('#raw-json-editor');
        const st = $('#raw-json-status');
        try {
          const parsed = JSON.parse(ta.value);
          ta.value = JSON.stringify(parsed, null, 2);
          st.textContent = 'Valid JSON';
          st.className = 'raw-status ok';
        } catch (err) {
          st.textContent = `Syntax error: ${err.message}`;
          st.className = 'raw-status err';
        }
      }

      if (e.target.closest('#btn-raw-apply')) {
        const ta = $('#raw-json-editor');
        const st = $('#raw-json-status');
        try {
          state.data = JSON.parse(ta.value);
          st.textContent = 'Applied!';
          st.className = 'raw-status ok';
          markDirty(true);
          showToast('Raw JSON applied');
        } catch (err) {
          st.textContent = `Syntax error: ${err.message}`;
          st.className = 'raw-status err';
          showToast('Invalid JSON syntax');
        }
      }
    });

    $('#btn-open-file')?.addEventListener('click', openLocalJson);
    $('#fallback-file-input')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          state.data = JSON.parse(String(reader.result));
          state.fileHandle = null;
          markDirty(false);
          renderActivePanel();
          showToast(`Loaded ${file.name}`);
        } catch {
          showToast('Invalid JSON file.');
        }
      };
      reader.readAsText(file);
    });

    $('#btn-save-file')?.addEventListener('click', saveLocalJson);
    $('#btn-download')?.addEventListener('click', downloadJson);
    $('#btn-copy')?.addEventListener('click', () => {
      if (!state.data || !navigator.clipboard) return;
      navigator.clipboard.writeText(JSON.stringify(state.data, null, 2)).then(
        () => showToast('JSON copied to clipboard!'),
        () => showToast('Copy failed')
      );
    });

    $('#btn-preview')?.addEventListener('click', () => {
      if (!state.data) return;
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(state.data));
      window.open('index.html?preview=1', '_blank', 'noopener');
    });

    $('#btn-github-push')?.addEventListener('click', () => {
      $('#github-push-modal')?.showModal();
    });
    $('#github-push-form')?.addEventListener('submit', pushToGithub);
  }

  async function init() {
    bindEvents();
    try {
      const res = await fetch(`${DATA_URL}?v=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.data = await res.json();
      if (state.data.brand?.logo) {
        const logo = $('#admin-brand-logo');
        if (logo) logo.src = state.data.brand.logo;
      }
      markDirty(false);
      renderActivePanel();
    } catch (err) {
      setStatus('LOAD ERROR');
      showToast(`Could not auto-load data/portfolio.json (${err.message}). Use Open JSON.`);
    }
    refreshIcons();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
