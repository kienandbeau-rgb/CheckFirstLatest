(() => {
  if (window.__checkfirstExtractor) return;

  const GENERIC_JOB_META_RE = /^(?:jobs?\s*(?:&|and)?\s*(?:careers?|vacanc\w+|search|listings?|board|portal)|careers?|vacanc\w+|job\s*(?:search|listings?|board|openings?|details?)|job\s+description|find\s+a\s+(?:job|role)|search\s+(?:\w+\s+){0,2}(?:jobs?|roles?|vacanc\w+|results?)|browse\s+(?:\w+\s+){0,2}(?:jobs?|roles?|vacanc\w+)|view\s+(?:jobs?|roles?|vacanc\w+)|all\s+(?:jobs|vacanc\w+)|latest\s+(?:jobs|vacanc\w+)|current\s+vacanc\w+|join\s+(?:us|our\s+team)|work\s+(?:for|with)\s+us|apply\s+(?:now|today|here)|talent\s+(?:network|pool|community)|recruitment(?:\s*portal)?|home(?:\s*page)?|welcome|untitled|upload(ed)?\s+job\s+advert?|engineering|hospitality|healthcare|retail|construction|education|logistics|administration|catering|teaching|customer service|driving|sales|easy\s*apply|save(?:\s*this)?\s*job(?:\s*now)?|share|hide|similar\s+jobs?|report\s+this\s+job|session\s+expired|refresh|promoted|full\s+job\s+description|see\s+more\s+jobs?|view\s+all|new|search\.\.\.|what|where|apply\s+now\s+for\s+immediate.*|\d+\s*(?:hrs?|hours?|mins?|minutes?|days?|weeks?|months?)\s+ago\b.*)$/i;
  const JOB_META_STAMP_RE = /\d+\s*(?:hrs?|hours?|mins?|minutes?|days?|weeks?|months?)\s+ago\b/i;
  // Employer names that carry no information. Kept in sync with `genericRe` in sanitizeJobMeta()
  // inside index.html - if the app learns a new one, add it here too.
  const GENERIC_COMPANY_RE = /^(?:employer(?:\s+not\s+named|\s+on\s+reed|\s+on\s+cv-library|\s+on\s+find\s+a\s+job)?|company(?:\s+not\s+named)?|organisation|your\s+organisation|jobs?\s*(?:&|and)\s*careers?|careers?|recruitment(?:\s+team)?|hiring\s+(?:manager|team)|confidential|unknown|not\s+(?:stated|specified|disclosed)|n\/a|tbc|untitled\s+role)$/i;

  // An employer is often glued into the title as "(12 January by Bluebird Care)" or a trailing "by X".
  // Keep the last one seen so grabCleanJob() can use it when the page has no dedicated employer node.
  let lastMetaCompany = '';
  function rememberCompany(name) {
    const s = String(name || '').trim();
    if (s && !lastMetaCompany) lastMetaCompany = s;
  }

  function stripMetaNoise(raw) {
    return String(raw || '')
      .replace(/\(([^)]*)\)/g, (full, inner) => {
        const by = inner.match(/\bby\s+([A-Z][\w'&.\s-]{1,60})$/i);
        if (by) { rememberCompany(by[1]); return ''; }
        if (/^(?:posted\b.*|\d{1,2}\s+[A-Za-z]+(?:\s+20\d{2})?|20\d{2})$/i.test(inner.trim())) return '';
        return full;
      })
      .replace(/\s*[-\u2013\u2014]\s*job\s+post\s*$/i, '')
      .replace(/\d+\s*(?:hrs?|hours?|mins?|minutes?|days?|weeks?|months?)\s+ago\b[\s\S]*$/i, '')
      .replace(/\b(?:posted\s+on\s+)?\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*(?:\s+20\d{2})?\s+\bby\s+([A-Z][\w'&.\s-]{1,60})$/i, (m, emp) => { rememberCompany(emp); return ''; })
      .replace(/\bby\s+([A-Z][\w'&.-]+(?:\s+[A-Z][\w'&.-]+){0,3})\s*$/, (m, emp) => { rememberCompany(emp); return ''; })
      .replace(/\s*[-\u2013\u2014\u00b7|,]+\s*$/, '')
      .replace(/^\s*[-\u2013\u2014\u00b7|,]+\s*/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function cleanJobTitle(raw) {
    const s = stripMetaNoise(raw);
    return (s && s.length >= 4 && s.length <= 100 && !GENERIC_JOB_META_RE.test(s) && !JOB_META_STAMP_RE.test(s)) ? s : '';
  }

  function cleanCompany(raw, title = '') {
    const s = stripMetaNoise(raw);
    if (!s || s.length < 2 || s.length > 80 || GENERIC_JOB_META_RE.test(s) || GENERIC_COMPANY_RE.test(s) || JOB_META_STAMP_RE.test(s)) return '';
    // A "company" that just repeats the job title is page chrome, not an employer.
    const t = String(title || '').toLowerCase();
    if (t && (s.toLowerCase() === t || (t.length > 5 && s.toLowerCase().includes(t) && s.length <= t.length + 12))) return '';
    return s;
  }

  function cleanExtractedAdvert(raw) {
    let text = String(raw || '')
      .replace(/\[([^\]]*)\]\(([^)]*)\)/g, '$1')
      .replace(/https?:\/\/\S+/gi, '')
      // Same residue cleanup as cleanAdvertForDisplay() in index.html: markdown links leave broken
      // brackets behind, and removed URLs leave empty parens. Whitespace is NOT collapsed here the
      // way the app does it, because this text keeps its line indentation for bullet structure.
      .replace(/\]|\[|\]\(/g, '')
      .replace(/\(\s*\)/g, '')
      .replace(/\r\n?/g, '\n')
      .replace(/\u00A0/g, ' ')
      .replace(/(\d)\s*\u2013\s*(?=\d)/g, '$1-')
      .replace(/\s*\u2013\s*/g, ' - ')
      .replace(/\s*\u2014\s*/g, ' - ')
      .replace(/^[ \t]+/gm, m => m.length >= 2 ? '  ' : '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    const footerCutRe = /(?:similar\s+jobs|recommended\s+jobs|see\s+more\s+jobs\s+like\s+this|report\s+this\s+job|people\s+also\s+(?:viewed|searched)|more\s+jobs\s+(?:from|like\s+this)|suggested\s+jobs|related\s+(?:jobs|searches)|jobs\s+you\s+may\s+like|create\s+(?:a\s+)?job\s+alert|get\s+email\s+updates\s+for\s+this\s+type\s+of\s+job)/i;
    const fm = text.match(footerCutRe);
    if (fm && fm.index >= 200) text = text.slice(0, fm.index);

    const dropLineRe = /^(?:skip to (?:main )?content|accept (?:all )?cookies|reject (?:all )?cookies|manage cookies|cookie policy|privacy policy|sign in|log in|register|upload cv|post a job|save job|report this job|apply now|easy apply|back to search|find jobs|company reviews|salary guide|menu|search(?:\.\.\.)?|search jobs|browse jobs|search results|help centre|terms & conditions|reed\.co\.uk|indeed|nhs jobs|cv-library|totaljobs|cwjobs|monster|refresh|what|where|home|new|share|hide|save|view all|promoted|session expired|\d+\s+(?:hrs?|hours?|mins?|minutes?|days?|weeks?|months?)\s+ago\b.*)$/i;
    const boilerplateLineRe = /\b(?:equal\s+opportunit(?:y|ies)\s+employer|disability\s+confident(?:\s+(?:employer|scheme))?|guaranteed\s+interview\s+scheme|strictly\s+no\s+(?:recruitment\s+)?agencies|no\s+agencies\s+please|civil\s+service\s+code\b|save\s+to\s+favou?rites)\b/i;
    text = text
      .replace(/([^\n])\s*(?=(?:Job Title|Rate of Pay|Contract Type|Type of Employment|Working Hours|Job Information|Main Duties|Key Duties|Key Responsibilities|Person Specification|Essential Criteria|Requirements)\b\s*:?)/gi, '$1\n')
      .replace(/(^|\s)-(?=[A-Z][a-z]{2,})/g, '$1\n- ');
    return text.split('\n').map(l => l.trimEnd()).filter(l => !dropLineRe.test(l.trim()) && !boilerplateLineRe.test(l.trim())).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function nodeToStructuredText(node) {
    if (!node) return '';
    const clone = node.cloneNode(true);
    clone.querySelectorAll('nav, header, footer, aside, script, style, form, noscript, svg, [aria-hidden="true"], [class*="hiddenContent"], [data-qa="UnhideJobBtn"]').forEach(n => n.remove());
    clone.querySelectorAll('li').forEach(li => {
      const hasParentLi = li.parentElement && li.parentElement.closest('li');
      li.insertBefore(document.createTextNode(hasParentLi ? '  - ' : '- '), li.firstChild);
    });
    const html = clone.innerHTML
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li|ul|ol|h[1-6]|tr|table|section|article|blockquote|header|footer|dd|dt)>/gi, '\n');
    const holder = document.createElement('div');
    holder.innerHTML = html;
    return cleanExtractedAdvert(holder.textContent || '');
  }

  function pickGovSummaryEmployer() {
    for (const dt of document.querySelectorAll('dl.govuk-summary-list dt, dl dt')) {
      if (/^(?:employer|company)\b/i.test((dt.textContent || '').trim())) {
        const dd = dt.nextElementSibling;
        if (dd && dd.tagName === 'DD') return (dd.innerText || dd.textContent || '').trim();
      }
    }
    return '';
  }

  function isJobDetailPage() {
    const host = location.hostname;
    if (host.includes('indeed.com')) {
      return Boolean(
        document.querySelector('#jobDescriptionText, .jobsearch-JobComponent-description, [data-testid="jobsearch-JobInfoHeader-title"]') ||
        /\/viewjob|vjk=/.test(location.href)
      );
    }
    if (host.includes('jobs.service.gov.uk')) {
      return /^\/jobs\/[0-9a-f]{12,}$/i.test(location.pathname);
    }
    return true;
  }

  function grabCleanJob() {
    const host = location.hostname;
    lastMetaCompany = '';
    let title = '';
    let company = '';
    let text = '';

    const pickText = (sel) => {
      const el = document.querySelector(sel);
      return el ? (el.innerText || el.textContent || '').trim() : '';
    };
    const pickDescription = (selectors) => {
      for (const sel of selectors) {
        for (const el of document.querySelectorAll(sel)) {
          const t = nodeToStructuredText(el);
          if (t.length >= 220) return t;
        }
      }
      return '';
    };

    if (host.includes('reed.co.uk')) {
      title = cleanJobTitle(pickText('h1, [data-qa="job-title"]'));
      company = cleanCompany(pickText('[data-qa="job-posted-by"] a, [data-qa="job-posted-by"], [itemprop="hiringOrganization"] span, [itemprop="hiringOrganization"]'));
      text = pickDescription(['[data-qa="job-description"]', '.description', '#description', '#job-description', '[itemprop="description"]']);
    } else if (host.includes('indeed.com')) {
      title = cleanJobTitle(pickText('[data-testid="jobsearch-JobInfoHeader-title"], h1'));
      company = cleanCompany(pickText('[data-testid="inlineHeader-companyName"] a, [data-testid="inlineHeader-companyName"], [data-company-name="true"]'));
      text = pickDescription(['#jobDescriptionText', '.jobsearch-JobComponent-description', '[id*="jobDescription"]']);
    } else if (host.includes('jobs.nhs.uk')) {
      title = cleanJobTitle(pickText('h1, #heading, .nhsuk-heading-xl'));
      company = cleanCompany(pickText('#employer_name, [data-test="employer-name"], .nhsuk-caption-l'));
      text = pickDescription(['#job_description', '.job-description', '#vacancy-details', 'main']);
    } else if (host.includes('jobs.service.gov.uk')) {
      title = cleanJobTitle(pickText('h1'));
      company = cleanCompany(pickText('[class*="company"], [class*="employer"]') || pickGovSummaryEmployer());
      text = pickDescription(['[class*="description"]', 'article', 'main']);
    } else if (host.includes('cv-library.co.uk')) {
      title = cleanJobTitle(pickText('h1'));
      company = cleanCompany(pickText('.job__company a, [class*="job-header"] [class*="company"], [itemprop="hiringOrganization"]'));
      text = pickDescription(['[class*="job__description"]', '.job-description', '#job-description', '[itemprop="description"]']);
    } else if (host.includes('civilservicejobs.service.gov.uk')) {
      title = cleanJobTitle(pickText('h1'));
      company = cleanCompany(pickText('[class*="employer"], [class*="company"], [data-qa="employer-name"]') || pickGovSummaryEmployer());
      text = pickDescription(['[class*="job-description"]', '[class*="description"]', 'article', 'main']);
    } else if (host.includes('jobsite.co.uk')) {
      title = cleanJobTitle(pickText('h1, [data-testid="job-title"]'));
      company = cleanCompany(pickText('[data-testid="company-name"], [class*="company"] [class*="name"], [itemprop="hiringOrganization"]'));
      text = pickDescription(['[data-testid="job-description"]', '[class*="job-description"]', 'article', 'main']);
    } else if (host.includes('charityjob.co.uk')) {
      title = cleanJobTitle(pickText('h1'));
      company = cleanCompany(pickText('[class*="organisation"], [class*="company"], [class*="employer"]'));
      text = pickDescription(['[class*="job-description"]', '[class*="description"]', 'article', 'main']);
    } else if (host.includes('linkedin.com')) {
      title = cleanJobTitle(pickText('h1, .job-details-jobs-unified-top-card__job-title, .top-card-layout__title'));
      company = cleanCompany(pickText('.job-details-jobs-unified-top-card__company-name a, .job-details-jobs-unified-top-card__company-name, .topcard__org-name-link'));
      text = pickDescription(['.jobs-description__content', '.show-more-less-html__markup', '.description__text', 'article', 'main']);
    } else if (host.includes('totaljobs.com') || host.includes('cwjobs.co.uk')) {
      title = cleanJobTitle(pickText('h1, [data-at="header-job-title"]'));
      company = cleanCompany(pickText('[data-at="header-company-name"], [data-genesis-element="COMPANY_NAME"] a, [itemprop="hiringOrganization"]'));
      text = pickDescription(['[data-at="job-ad-content"]', '.job-description', '[class*="job-description"]', 'article', 'main']);
    } else if (host.includes('monster.co.uk')) {
      title = cleanJobTitle(pickText('h1, [data-testid="jobTitle"]'));
      company = cleanCompany(pickText('[data-testid="company"], [class*="companyName"]'));
      text = pickDescription(['[data-testid="jobDescription"]', '.job-description', 'article', 'main']);
    }

    if (!text) text = nodeToStructuredText(document.querySelector('main, article, #jobDescriptionText, .description') || document.body);
    if (!title) title = cleanJobTitle(pickText('h1') || (document.title || '').split('|')[0]);
    // Re-check the employer against the finished title (page chrome often echoes it) and fall back to
    // an employer that was glued into the title's "(12 January by Bluebird Care)" tail.
    company = cleanCompany(company, title) || cleanCompany(lastMetaCompany, title);

    return { title, company, url: location.href, text: text.slice(0, 15000) };
  }

  function bytesToBase64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  async function encodeJobHash(job) {
    const jsonBytes = new TextEncoder().encode(JSON.stringify(job));
    if (jsonBytes.length > 1400 && typeof CompressionStream !== 'undefined') {
      try {
        const compressed = await new Response(new Blob([jsonBytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
        const gzBytes = new Uint8Array(compressed);
        if (gzBytes.length < jsonBytes.length) {
          return `#jobz=${encodeURIComponent(bytesToBase64(gzBytes))}`;
        }
      } catch {}
    }
    return `#job=${encodeURIComponent(bytesToBase64(jsonBytes))}`;
  }

  function isValidCheckFirstUrl(url) {
    return /^(?:https?:\/\/|file:\/\/\/)/i.test(String(url || '').trim());
  }

  window.__checkfirstExtractor = {
    grabCleanJob,
    isJobDetailPage,
    encodeJobHash,
    isValidCheckFirstUrl
  };
})();
