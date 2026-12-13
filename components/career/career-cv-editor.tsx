"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SmartTextarea } from "@/components/ui/smart-textarea";
import {
  CAREER_CV_LIST_MAX,
  careerCvFromCoachText,
  emptyCareerCv,
  type CareerCvEducation,
  type CareerCvExperience,
  type CareerCvLanguage,
  type CareerCvLink,
  type CareerCvView,
} from "@/lib/career/cv-model";
import { TALENT_DIRECTORY_PROVINCES } from "@/lib/career/talent-directory";
import { parseRailClientJson } from "@/lib/ui/parse-rail-json";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";

const EMPTY_EXPERIENCE: CareerCvExperience = { title: "", company: "", period: "", detail: "" };
const EMPTY_EDUCATION: CareerCvEducation = { school: "", degree: "", period: "" };
const EMPTY_LANGUAGE: CareerCvLanguage = { name: "", level: "" };
const EMPTY_LINK: CareerCvLink = { label: "", url: "" };

export function CareerCvEditor({
  initialCv = null,
  importText = null,
}: {
  initialCv?: CareerCvView | null;
  importText?: string | null;
}) {
  const [cv, setCv] = useState<CareerCvView>(initialCv ?? emptyCareerCv());
  const [skillsText, setSkillsText] = useState((initialCv?.skills ?? []).join(", "));
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!importText?.trim()) {
      return;
    }
    setCv((prev) => {
      const draft = careerCvFromCoachText({
        fullName: prev.fullName,
        headline: prev.headline,
        city: prev.city,
        cvText: importText,
      });
      return {
        ...prev,
        summary: draft.summary,
        experiences: draft.experiences.length > 0 ? draft.experiences : prev.experiences,
        educations: draft.educations.length > 0 ? draft.educations : prev.educations,
        languages: draft.languages.length > 0 ? draft.languages : prev.languages,
        links: draft.links.length > 0 ? draft.links : prev.links,
        skills: draft.skills.length > 0 ? draft.skills : prev.skills,
      };
    });
    setNotice("AI Koç taslağı CV editörüne aktarıldı. Kaydettiğinde kalıcı olur.");
  }, [importText]);

  async function onSave(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const skills = skillsText
        .split(",")
        .map((row) => row.trim())
        .filter(Boolean)
        .slice(0, 40);
      const response = await fetch(
        "/api/career/cv",
        withRailApiVersion({
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            fullName: cv.fullName,
            headline: cv.headline,
            city: cv.city,
            summary: cv.summary,
            experiences: cv.experiences,
            educations: cv.educations,
            skills,
            languages: cv.languages,
            links: cv.links,
            contactOptIn: cv.contactOptIn,
          }),
        }),
      );
      const parsed = parseRailClientJson<{ cv: CareerCvView }>(await response.json().catch(() => null));
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      setCv(parsed.data.cv);
      setSkillsText(parsed.data.cv.skills.join(", "));
      setNotice("CV kaydedildi.");
    } catch {
      setError("CV kaydedilemedi.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Card eyebrow="YetkinCV" title="YetkinCV stüdyosu">
      <form className="space-y-3" onSubmit={(event) => void onSave(event)}>
        <p className="text-sm text-[var(--muted)]">
          Ad, başlık, şehir, özet, deneyim, eğitim, dil ve portföy bağlarını kaydet. PDF/DOCX buradan iner.
        </p>
        <Input
          value={cv.fullName}
          onChange={(event) => setCv((prev) => ({ ...prev, fullName: event.target.value }))}
          placeholder="Ad Soyad"
          maxLength={120}
          required
        />
        <Input
          value={cv.headline}
          onChange={(event) => setCv((prev) => ({ ...prev, headline: event.target.value }))}
          placeholder="Başlık / hedef rol"
          maxLength={200}
        />
        <label className="block text-sm text-[var(--muted)]">
          Şehir
          <select
            className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
            value={cv.city}
            onChange={(event) => setCv((prev) => ({ ...prev, city: event.target.value }))}
          >
            <option value="">Seçilmedi</option>
            {TALENT_DIRECTORY_PROVINCES.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
        </label>
        <SmartTextarea
          value={cv.summary}
          onChange={(event) => setCv((prev) => ({ ...prev, summary: event.target.value }))}
          placeholder="Özet (en fazla 4000 karakter)"
          maxLength={4000}
          rows={6}
        />
        <Input
          value={skillsText}
          onChange={(event) => setSkillsText(event.target.value)}
          placeholder="Yetkinlik etiketleri (virgülle)"
          maxLength={800}
        />

        <section className="space-y-2 rounded-xl border border-[var(--border)] p-3">
          <p className="text-sm font-semibold text-[var(--foreground)]">Deneyim</p>
          {cv.experiences.map((row, index) => (
            <div key={`exp-${index}`} className="grid gap-2 rounded-lg border border-[var(--border)] p-2">
              <Input
                value={row.title}
                onChange={(event) =>
                  setCv((prev) => ({
                    ...prev,
                    experiences: prev.experiences.map((item, i) =>
                      i === index ? { ...item, title: event.target.value } : item,
                    ),
                  }))
                }
                placeholder="Pozisyon"
                maxLength={120}
              />
              <Input
                value={row.company}
                onChange={(event) =>
                  setCv((prev) => ({
                    ...prev,
                    experiences: prev.experiences.map((item, i) =>
                      i === index ? { ...item, company: event.target.value } : item,
                    ),
                  }))
                }
                placeholder="Kurum"
                maxLength={120}
              />
              <Input
                value={row.period}
                onChange={(event) =>
                  setCv((prev) => ({
                    ...prev,
                    experiences: prev.experiences.map((item, i) =>
                      i === index ? { ...item, period: event.target.value } : item,
                    ),
                  }))
                }
                placeholder="Dönem"
                maxLength={60}
              />
              <SmartTextarea
                value={row.detail}
                onChange={(event) =>
                  setCv((prev) => ({
                    ...prev,
                    experiences: prev.experiences.map((item, i) =>
                      i === index ? { ...item, detail: event.target.value } : item,
                    ),
                  }))
                }
                placeholder="Özet"
                maxLength={800}
                rows={3}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setCv((prev) => ({
                    ...prev,
                    experiences: prev.experiences.filter((_, i) => i !== index),
                  }))
                }
              >
                Satırı sil
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={cv.experiences.length >= CAREER_CV_LIST_MAX}
            onClick={() =>
              setCv((prev) => ({
                ...prev,
                experiences: [...prev.experiences, EMPTY_EXPERIENCE],
              }))
            }
          >
            Deneyim ekle
          </Button>
        </section>

        <section className="space-y-2 rounded-xl border border-[var(--border)] p-3">
          <p className="text-sm font-semibold text-[var(--foreground)]">Eğitim</p>
          {cv.educations.map((row, index) => (
            <div key={`edu-${index}`} className="grid gap-2 rounded-lg border border-[var(--border)] p-2 sm:grid-cols-3">
              <Input
                value={row.school}
                onChange={(event) =>
                  setCv((prev) => ({
                    ...prev,
                    educations: prev.educations.map((item, i) =>
                      i === index ? { ...item, school: event.target.value } : item,
                    ),
                  }))
                }
                placeholder="Okul"
                maxLength={120}
              />
              <Input
                value={row.degree}
                onChange={(event) =>
                  setCv((prev) => ({
                    ...prev,
                    educations: prev.educations.map((item, i) =>
                      i === index ? { ...item, degree: event.target.value } : item,
                    ),
                  }))
                }
                placeholder="Bölüm"
                maxLength={120}
              />
              <Input
                value={row.period}
                onChange={(event) =>
                  setCv((prev) => ({
                    ...prev,
                    educations: prev.educations.map((item, i) =>
                      i === index ? { ...item, period: event.target.value } : item,
                    ),
                  }))
                }
                placeholder="Yıl"
                maxLength={60}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="sm:col-span-3"
                onClick={() =>
                  setCv((prev) => ({
                    ...prev,
                    educations: prev.educations.filter((_, i) => i !== index),
                  }))
                }
              >
                Satırı sil
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={cv.educations.length >= CAREER_CV_LIST_MAX}
            onClick={() =>
              setCv((prev) => ({
                ...prev,
                educations: [...prev.educations, EMPTY_EDUCATION],
              }))
            }
          >
            Eğitim ekle
          </Button>
        </section>

        <section className="space-y-2 rounded-xl border border-[var(--border)] p-3">
          <p className="text-sm font-semibold text-[var(--foreground)]">Diller</p>
          {cv.languages.map((row, index) => (
            <div key={`lang-${index}`} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <Input
                value={row.name}
                onChange={(event) =>
                  setCv((prev) => ({
                    ...prev,
                    languages: prev.languages.map((item, i) =>
                      i === index ? { ...item, name: event.target.value } : item,
                    ),
                  }))
                }
                placeholder="Dil"
                maxLength={40}
              />
              <Input
                value={row.level}
                onChange={(event) =>
                  setCv((prev) => ({
                    ...prev,
                    languages: prev.languages.map((item, i) =>
                      i === index ? { ...item, level: event.target.value } : item,
                    ),
                  }))
                }
                placeholder="Seviye"
                maxLength={40}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setCv((prev) => ({
                    ...prev,
                    languages: prev.languages.filter((_, i) => i !== index),
                  }))
                }
              >
                Sil
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={cv.languages.length >= 12}
            onClick={() =>
              setCv((prev) => ({
                ...prev,
                languages: [...prev.languages, EMPTY_LANGUAGE],
              }))
            }
          >
            Dil ekle
          </Button>
        </section>

        <section className="space-y-2 rounded-xl border border-[var(--border)] p-3">
          <p className="text-sm font-semibold text-[var(--foreground)]">Portföy bağları</p>
          {cv.links.map((row, index) => (
            <div key={`link-${index}`} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
              <Input
                value={row.label}
                onChange={(event) =>
                  setCv((prev) => ({
                    ...prev,
                    links: prev.links.map((item, i) =>
                      i === index ? { ...item, label: event.target.value } : item,
                    ),
                  }))
                }
                placeholder="Etiket"
                maxLength={60}
              />
              <Input
                value={row.url}
                onChange={(event) =>
                  setCv((prev) => ({
                    ...prev,
                    links: prev.links.map((item, i) =>
                      i === index ? { ...item, url: event.target.value } : item,
                    ),
                  }))
                }
                placeholder="https://"
                maxLength={300}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setCv((prev) => ({
                    ...prev,
                    links: prev.links.filter((_, i) => i !== index),
                  }))
                }
              >
                Sil
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={cv.links.length >= 12}
            onClick={() =>
              setCv((prev) => ({
                ...prev,
                links: [...prev.links, EMPTY_LINK],
              }))
            }
          >
            Bağ ekle
          </Button>
        </section>

        <label className="flex items-center gap-2 text-sm text-[var(--foreground)]">
          <input
            type="checkbox"
            checked={cv.contactOptIn}
            onChange={(event) => setCv((prev) => ({ ...prev, contactOptIn: event.target.checked }))}
          />
          Kamu kartında iletişim talebi formuna izin ver (KVKK)
        </label>
        {error ? <p className="text-sm text-[var(--rose)]">{error}</p> : null}
        {notice ? <p className="text-sm text-[var(--emerald)]">{notice}</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending} size="sm">
            {pending ? "Kaydediliyor…" : "CV'yi kaydet"}
          </Button>
          <a
            className="inline-flex items-center rounded-md border border-[var(--border)] px-3 py-1.5 text-sm"
            href="/api/career/cv/export?format=pdf"
          >
            PDF İndir
          </a>
          <a
            className="inline-flex items-center rounded-md border border-[var(--border)] px-3 py-1.5 text-sm"
            href="/api/career/cv/export?format=docx"
          >
            DOCX İndir
          </a>
        </div>
      </form>
    </Card>
  );
}
