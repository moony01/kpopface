/**
 * Result data validation shared by the result router and dynamic result views.
 *
 * Result data lives in sessionStorage, so it must be treated as untrusted even
 * though it was normally produced by the local model. This module keeps the
 * allowed values small before they reach a template or a style attribute.
 */
(function (global) {
  'use strict';

  var AGENCY_NAMES = {
    sm: 'SM',
    jyp: 'JYP',
    yg: 'YG'
  };
  var MAX_TEXT_LENGTH = 2000;
  var MAX_IMAGE_LENGTH = 4 * 1024 * 1024;

  function normalizeAgency(value) {
    if (typeof value !== 'string') return null;
    var agency = value.toLowerCase();
    return Object.prototype.hasOwnProperty.call(AGENCY_NAMES, agency) ? agency : null;
  }

  function normalizePercent(value) {
    var number = Number(value);
    if (!Number.isFinite(number)) return 0;
    return Math.round(Math.max(0, Math.min(100, number)));
  }

  function normalizePredictions(predictions) {
    if (!Array.isArray(predictions)) return [];

    return predictions.map(function (item) {
      if (!item || typeof item !== 'object') return null;
      var agency = normalizeAgency(item.agency);
      if (!agency) return null;
      return {
        agency: agency,
        percent: normalizePercent(item.percent)
      };
    }).filter(Boolean);
  }

  function normalizeGender(value) {
    return value === 'male' ? 'male' : 'female';
  }

  function normalizeText(value) {
    if (typeof value !== 'string') return '';
    return value.slice(0, MAX_TEXT_LENGTH);
  }

  function normalizeImage(value) {
    if (typeof value !== 'string' || value.length > MAX_IMAGE_LENGTH) return '';
    if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i.test(value)) return value;
    if (/^blob:/i.test(value)) return value;
    return '';
  }

  function normalizeResult(value) {
    var parsed = value;
    if (typeof value === 'string') {
      try {
        parsed = JSON.parse(value);
      } catch (error) {
        return null;
      }
    }

    if (!parsed || typeof parsed !== 'object') return null;
    var results = normalizePredictions(parsed.results);
    if (!results.length) return null;

    return {
      id: normalizeText(parsed.id).slice(0, 64),
      timestamp: Number.isFinite(Number(parsed.timestamp)) ? Number(parsed.timestamp) : 0,
      gender: normalizeGender(parsed.gender),
      image: normalizeImage(parsed.image),
      results: results,
      resultTitle: normalizeText(parsed.resultTitle),
      resultExplain: normalizeText(parsed.resultExplain),
      resultCeleb: normalizeText(parsed.resultCeleb),
      viewedDetail: parsed.viewedDetail === true
    };
  }

  // Restore a tab-local, language-scoped result on the test page.
  // The authentication return hint never contains this data.
  var pendingKey = 'kpopface_pending_result';
  var maxAge = 60 * 60 * 1000;

  function clearLocal() {
    try { sessionStorage.removeItem(pendingKey); } catch { /* Optional storage. */ }
  }

  function localResult(data) {
    if (!data || !Number.isSafeInteger(data.timestamp) || data.timestamp > Date.now()
        || Date.now() - data.timestamp >= maxAge) return null;
    var safe = normalizeResult(data);
    if (safe) delete safe.image;
    return safe;
  }

  function saveLocal(data) {
    var safe = localResult(data);
    if (!safe) return false;
    safe.lang = document.documentElement.lang || 'ko';
    try {
      sessionStorage.setItem(pendingKey, JSON.stringify(safe));
      return true;
    } catch {
      clearLocal();
      return false;
    }
  }

  function readLocal() {
    try {
      var data = JSON.parse(sessionStorage.getItem(pendingKey));
      if (data && data.lang === (document.documentElement.lang || 'ko')) return localResult(data);
    } catch { /* Private mode and invalid records must not break the free test. */ }
    return null;
  }

  global.KpopfaceResultSecurity = {
    clearLocal: clearLocal,
    saveLocal: saveLocal,
    readLocal: readLocal,
    agencyNames: AGENCY_NAMES,
    normalizeAgency: normalizeAgency,
    normalizePercent: normalizePercent,
    normalizePredictions: normalizePredictions,
    normalizeResult: normalizeResult,
    parseStoredResult: normalizeResult
  };
}(window));
