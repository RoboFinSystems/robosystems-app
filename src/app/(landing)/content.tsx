'use client'

import ApplicationsSection from '@/components/landing/ApplicationsSection'
import BuildSection from '@/components/landing/BuildSection'
import DeploymentSection from '@/components/landing/DeploymentSection'
import FeaturesGrid from '@/components/landing/FeaturesGrid'
import FinalCTA from '@/components/landing/FinalCTA'
import Footer from '@/components/landing/Footer'
import Header from '@/components/landing/Header'
import HeroSection from '@/components/landing/HeroSection'
import InsideOutsideSection from '@/components/landing/InsideOutsideSection'
import OpenSourceSection from '@/components/landing/OpenSourceSection'
import ProductOverview from '@/components/landing/ProductOverview'
import SECRepositorySection from '@/components/landing/SECRepositorySection'
import { NodeGlow } from '@robosystems/core/graph-stage'

export default function LandingPageContent() {
  return (
    <div className="min-h-screen bg-black">
      <Header />
      <NodeGlow />

      <main>
        <HeroSection />
        <InsideOutsideSection />
        <ProductOverview />
        <FeaturesGrid />
        <OpenSourceSection />
        <DeploymentSection />
        <ApplicationsSection />
        <SECRepositorySection />
        <BuildSection />
        <FinalCTA />
      </main>

      <Footer />
    </div>
  )
}
