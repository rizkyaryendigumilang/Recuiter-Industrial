'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/lib/language-context';
import { pb } from '@/lib/pocketbase';
import { FALLBACK_SERVICES_CATALOG } from '@/lib/mock-data';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { RecordModel } from 'pocketbase';
import { 
  HeartHandshake, 
  Clock, 
  CheckCircle2, 
  Sparkles, 
  UserCheck, 
  Building2, 
  Award,
  Calendar
} from 'lucide-react';

export default function ServicesPage() {
  const { language } = useLanguage();
  const isEn = language === 'en';

  const [services, setServices] = useState<RecordModel[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('all');

  const categoryFilterMap: Record<string, string> = {
    'srv-01': 'counseling',
    'srv-02': 'assessment',
    'srv-03': 'coaching',
    'srv-04': 'industrial',
  };
  const fallbackServices = Object.keys(categoryFilterMap).map((id) => ({
    ...FALLBACK_SERVICES_CATALOG[id],
    category: categoryFilterMap[id],
  })) as RecordModel[];

  useEffect(() => {
    async function loadServices() {
      try {
        const fetched = await pb.collection('services_catalog').getFullList({
          filter: 'is_active = true',
          sort: 'price',
        });
        if (fetched.length > 0) {
          setServices(fetched);
        } else {
          setServices(fallbackServices);
        }
      } catch {
        setServices(fallbackServices);
      }
    }
    loadServices();
  }, []);

  const filteredServices = services.filter((s) => {
    if (selectedCategory === 'all') return true;
    const cat = String(s.category || '').toLowerCase();
    const pilarMap: Record<string, string> = {
      counseling: 'pilar c',
      assessment: 'pilar a',
      coaching: 'pilar b',
    };
    return cat === selectedCategory || cat.includes(pilarMap[selectedCategory] || selectedCategory);
  });

  return (
    <div className="min-h-screen bg-[#FAFAFA] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-8">

        {/* Header Title */}
        <div className="text-center space-y-2 border-b border-[#E8E8EC] pb-6">
          <Badge className="bg-[#F6F8FA] text-[#0D1117] border-[#E1E4E8] text-xs py-1 px-3 font-mono">
            <HeartHandshake className="w-3.5 h-3.5 mr-1 text-amber-600" />
            LAYANAN PSIKOLOGI TERAPAN & ASESMEN 2026
          </Badge>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#0A0A0A] tracking-tight">
            {isEn ? 'Psychological Counseling & Assessment Services' : 'Katalog Konseling Karir & Asesmen'}
          </h1>
          <p className="text-xs sm:text-sm text-[#6B6B6B] max-w-2xl mx-auto">
            {isEn
              ? 'Book licensed psychological counseling, career transition coaching, or corporate psychometric evaluation packages.'
              : 'Dapatkan pendampingan karir dari psikolog berlisensi SIPP/HIMPSI dan paket asesmen psikometri terstandar industri.'}
          </p>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-4">
            {[
              { id: 'all', label: 'Semua Layanan' },
              { id: 'counseling', label: 'Konseling Individu' },
              { id: 'assessment', label: 'Asesmen Perusahaan (B2B)' },
              { id: 'coaching', label: 'Bedah CV & Interview' },
            ].map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                  selectedCategory === cat.id
                    ? 'bg-[#1D1D1F] text-white shadow-sm'
                    : 'bg-white border border-[#E8E8EC] text-[#6B6B6B] hover:text-[#0A0A0A]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Services Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredServices.map((srv) => (
            <Card
              key={srv.id}
              className="border-[#E8E8EC] hover:border-neutral-400 shadow-sm hover:shadow-md transition-all bg-white rounded-2xl flex flex-col justify-between"
            >
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="outline" className="text-[10px] uppercase font-bold text-amber-800 bg-amber-50 border-amber-200 font-mono">
                    {srv.category || 'Service'}
                  </Badge>
                  <span className="text-xs text-[#86868B] flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{srv.duration || '60 Menit'}</span>
                  </span>
                </div>
                <CardTitle className="text-lg font-bold text-[#0A0A0A] mt-2">
                  <Link href={`/services/${srv.id}`} className="hover:text-primary transition-colors">
                    {srv.title}
                  </Link>
                </CardTitle>
                <CardDescription className="text-xs text-[#6B6B6B] leading-relaxed">
                  {srv.description}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                {srv.features && Array.isArray(srv.features) && (
                  <div className="space-y-1.5 bg-[#FAFAFA] p-3.5 rounded-xl border border-[#E8E8EC] text-xs">
                    <p className="font-semibold text-[#0A0A0A] text-[11px] uppercase tracking-wider">
                      Fasilitas yang didapatkan:
                    </p>
                    {srv.features.map((feat: string, idx: number) => (
                      <div key={idx} className="flex items-center gap-2 text-[#4B5563]">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-[#F5F5F7] gap-2">
                  <div>
                    <p className="text-[10px] text-[#86868B] uppercase font-semibold">Biaya Layanan</p>
                    <p className="text-lg font-black text-[#0A0A0A] font-mono">
                      Rp {Number(srv.price || 0).toLocaleString('id-ID')}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link href={`/services/${srv.id}`}>
                      <Button variant="ghost" size="sm" className="text-xs h-10 px-3 text-muted-foreground hover:text-foreground">
                        Detail
                      </Button>
                    </Link>
                    <Link href={`/booking/${srv.id}`}>
                      <Button className="bg-[#0D1117] hover:bg-[#21262D] text-white rounded-xl text-xs font-semibold h-10 px-4 gap-1.5 shadow-sm">
                        <Calendar className="w-3.5 h-3.5 text-amber-400" />
                        <span>Pesan Sesi</span>
                      </Button>
                    </Link>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

      </div>
    </div>
  );
}
