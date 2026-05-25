/** @odoo-module **/

console.log("🔥🔥🔥 BIZVIBE JS IS LOADING! 🔥🔥🔥");

import { registry } from "@web/core/registry";
import { Component, useState, onWillStart, onPatched, markup } from "@odoo/owl";
import { useService } from "@web/core/utils/hooks";
import { searchCompanies, getCompanyProfile } from "./mockApiService";

class BizVibeSmartSearch extends Component {
    setup() {
        this.orm = useService("orm");
        this.action = useService("action");
        this.notification = useService("notification");

        this.state = useState({
            searchQuery: "",
            currentView: "search",  // "search", "results", or "profile"
            hasResults: false,
            aiSummary: "",
            aiOverviewExpanded: true,  // Default to expanded
            results: [],
            selectedCompany: null,
            companyProfile: null,
            isLoading: false,
            profileActiveTab: "overview",  // "overview", "executives", "contact", "social"
            popularSearches: [
                "I need a specialized cold chain logistics provider for medical vaccines in Africa.",
                "Find me a supplier of laboratory equipment for biochemical research.",
                "I want a vendor that offers RFID tracking solutions for inventory management."
            ]
        });

        onWillStart(async () => {
            // Check if launched with a default query (from Enrich button)
            const params = this.props.action.params;
            if (params && params.default_search_query) {
                this.state.searchQuery = params.default_search_query;
                // Trigger search after mount
                setTimeout(() => this._onSearch(), 100);
            }
        });

    }

    _onSearchKeydown(ev) {
        if (ev.key === "Enter") {
            this._onSearch();
        }
    }
async _onSearch() {
    if (!this.state.searchQuery) return;

    this.state.isLoading = true;
    this.state.currentView = "results";
    
    // Auto scroll to top when starting search
    this._autoScrollToTop();

    try {
        // Show progress notifications
        this.notification.add("Connecting to BizVibe Intelligence...", { type: "info" });

        // Call API service
        const searchResult = await searchCompanies(this.state.searchQuery);

        this.notification.add("Analyzing company profiles...", { type: "info" });

        if (searchResult.status === 1 && searchResult.data && searchResult.data.companies) {
            // Transform API data to component format
            this.state.results = searchResult.data.companies.map((company, index) => ({
                id: index + 1,
                organization_reference_id: company.organization_reference_id,
                name: company.name || company.organization_name,
                type: company.type || company.company_type || "Private",
                employees: company.employees || company.employee_range || "N/A",
                revenue: company.revenue || company.revenue_range || "N/A",
                location: company.location || `${company.city || ""}, ${company.country || "India"}`,
                city: company.city || "",
                country: company.country || "India",
                website: company.website || company.organization_website || "",
                description: company.description || company.overview || "No description available",
                domain: company.domain || "",
                rank: company.rank || index + 1,
                ranked_list_text: searchResult.data.ranked_company_list[index] || ""
            }));

            this.state.hasResults = true;
            this.state.totalRecord = searchResult.data.total_record || this.state.results.length;
            
            // Store ranked company list for AI summary
            this.state.rankedCompanyList = searchResult.data.ranked_company_list || [];
            
            // Use AI response from API if available, otherwise generate
            if (searchResult.data.ai_response) {
                this.state.aiSummary = this._formatAISummary(
                    searchResult.data.ai_response,
                    searchResult.data.followup_question,
                    searchResult.data.suggestions_section,
                    searchResult.data.ai_sources,
                    searchResult.data.ranked_company_list  // Add this parameter
                );
            } else {
                // Generate AI Summary
                this.state.aiSummary = this._generateAISummary(this.state.searchQuery, this.state.results);
            }
            
            this.state.aiSummaryHtml = markup(this._renderMarkdown(this.state.aiSummary));

            this.notification.add(`Found ${this.state.results.length} companies!`, { type: "success" });
            
            // Auto scroll to top after results load
            this._autoScrollToTop();
        } else {
            this.notification.add("No companies found. Try a different search.", { type: "warning" });
            this.state.hasResults = false;
        }
    } catch (error) {
        console.error("Search error:", error);
        this.notification.add("Search failed. Please try again.", { type: "danger" });
        this.state.hasResults = false;
    } finally {
        this.state.isLoading = false;
    }
}
// New method to format AI summary from API response
// Enhanced method to format AI summary from API response including ranked company list
_formatAISummary(aiResponse, followupQuestion, suggestionsSection, aiSources, rankedCompanyList) {
    let summary = "";
    
    // Add main AI response
    if (aiResponse) {
        summary += aiResponse + "\n\n";
    }
    
    // Add ranked company list as bullet points
    if (rankedCompanyList && rankedCompanyList.length > 0) {
        summary += "**Top Companies:**\n\n";
        rankedCompanyList.forEach((company, index) => {
            // Remove markdown links and clean up
            let companyText = company.replace(/\[|\]\([^)]*\)/g, '');
            summary += `• ${companyText}\n`;
        });
        summary += "\n";
    }
    
    //if (followupQuestion) {
     //   summary += `**Follow-up Question:** ${followupQuestion}\n\n`;
   // }
    
   // if (suggestionsSection) {
   //     summary += `**Suggestions:** ${suggestionsSection}\n\n`;
   // }
    
    //if (aiSources && aiSources.length > 0) {
    //    summary += `**Sources:** ${aiSources.join(", ")}`;
    //}
    
    return summary;
}
// Get color for risk meter bar
_getRiskBarColor(riskScore) {
    const score = parseFloat(riskScore);
    if (isNaN(score)) return '#94a3b8';
    
    if (score <= 2.0) return '#10b981';      // Green - Low Risk
    if (score <= 4.0) return '#f59e0b';      // Yellow - Medium Risk
    return '#ef4444';                         // Red - High Risk
}

// Get risk level based on score
_getRiskLevel(riskScore) {
    const score = parseFloat(riskScore);
    if (isNaN(score)) return 'Unknown';
    
    if (score <= 2.0) return 'Low Risk';
    if (score <= 4.0) return 'Medium Risk';
    return 'High Risk';
}

// Initialize risk score display with animation if needed
_initRiskScore(score) {
    if (!score) return;
    
    const riskScore = Number(score);
    const riskPercentage = (riskScore / 5) * 100;
    
    // You can add animation logic here if needed
    setTimeout(() => {
        // Remove any loading states or animations
        const needle = document.getElementById("risk-meter-needle");
        if (needle) {
            needle.classList.remove("needle-animation");
        }
    }, 1000);
}
    _generateAISummary(query, results) {
        if (!results || results.length === 0) {
            return "No companies found matching your search criteria.";
        }

        const topCompanies = results.slice(0, 5);
        let summary = `I have compiled a list of **${results.length} companies** matching "${query}", based on publicly available information. These companies are ranked based on their relevance and market presence.\n\n`;

        topCompanies.forEach(company => {
            summary += `**${company.name}**: ${company.description} ${company.website}\n\n`;
        });

        return summary;
    }

    _setQuery(query) {
        this.state.searchQuery = query;
        this._onSearch();
    }

// Get needle rotation based on risk score (0-5 scale)
_getNeedleRotation(riskScore) {
    if (!riskScore && riskScore !== 0) return -45; // Default position if no score
    
    const score = parseFloat(riskScore);
    if (isNaN(score)) return -45;
    
    // Map risk score (0-5) to rotation angle (-45deg to 45deg)
    // -45deg (far left/Low Risk) to 45deg (far right/High Risk)
    const minAngle = -45;
    const maxAngle = 45;
    const percentage = score / 5; // 0 to 1
    
    return minAngle + (percentage * (maxAngle - minAngle));
}

// Initialize risk score with animation
_initRiskScore(score) {
    if (!score && score !== 0) return;
    
    this.risk_load = true;
    const riskScore = Number(score);
    
    // Set risk color based on score
    if (riskScore >= 0 && riskScore <= 2) {
        this.risk_color = "low_risk_block";
    } else if (riskScore >= 2.1 && riskScore <= 4) {
        this.risk_color = "med_risk_block";
    } else if (riskScore >= 4.1 && riskScore <= 5) {
        this.risk_color = "high_risk_block";
    }
    
    // Add animation class to needle
    setTimeout(() => {
        const needle = document.getElementById("risk-meter-needle");
        if (needle) {
            needle.classList.add("needle-animation");
            
            // Remove animation class after animation completes
            setTimeout(() => {
                needle.classList.remove("needle-animation");
            }, 1000);
        }
        this.risk_load = false;
    }, 100);
}

// Helper methods for risk level classes
// Helper methods for risk level classes
_isLowRisk(riskScore) {
    const score = parseFloat(riskScore);
    return !isNaN(score) && score <= 2.0;
}

_isMediumRisk(riskScore) {
    const score = parseFloat(riskScore);
    return !isNaN(score) && score > 2.0 && score <= 4.0;
}

_isHighRisk(riskScore) {
    const score = parseFloat(riskScore);
    return !isNaN(score) && score > 4.0;
}
    async _viewCompanyProfile(company) {
    this.state.isLoading = true;
    this.state.selectedCompany = company;
    
    this._autoScrollToTop();

    try {
        this.notification.add(`Loading profile for ${company.name}...`, { type: "info" });

        const profileData = await getCompanyProfile(company.organization_reference_id);

        if (profileData.status === 1 && profileData.data) {
            this.state.companyProfile = profileData.data;
            
            // Ensure risk_score is available
            if (!this.state.companyProfile.risk_score && company.score) {
                this.state.companyProfile.risk_score = company.score.risk_score || 0;
            }
            
            this.state.currentView = "profile";
            this.state.profileActiveTab = "overview";
            
            // Initialize risk score with animation
            this._initRiskScore(this.state.companyProfile.risk_score);
            
            this.notification.add("Profile loaded successfully!", { type: "success" });
            this._autoScrollToTop();
        } else {
            this.notification.add("Could not load company profile. Using sample data.", { type: "warning" });
            this.state.currentView = "profile";
            this._autoScrollToTop();
        }
    } catch (error) {
        console.error("Profile load error:", error);
        this.notification.add("Failed to load profile. Please try again.", { type: "danger" });
    } finally {
        this.state.isLoading = false;
    }
}
    // Get current scroll position
    _getScrollPosition() {
        const container = document.querySelector('.bizvibe_results, .bizvibe_profile_new');
        return container ? container.scrollTop : 0;
    }

    // Scroll to top of results/profile
    _scrollToTop() {
        const container = document.querySelector('.bizvibe_results, .bizvibe_profile_new');
        if (container) {
            container.scrollTo({
                top: 0,
                behavior: 'smooth'
            });
        }
    }

    // Auto scroll to top when switching views
    _autoScrollToTop() {
        setTimeout(() => {
            this._scrollToTop();
        }, 100);
    }

   _backToResults() {
    this.state.currentView = "results";
    this.state.selectedCompany = null;
    this.state.companyProfile = null;
    // Auto scroll to top when going back to results
    this._autoScrollToTop();
}
     // Open Google Maps with company location
    _openGoogleMaps(locationData) {
        if (!locationData) return;
        
        // Check if we have latitude and longitude
        if (locationData.latitude && locationData.longitude) {
            // Open Google Maps with coordinates
            const mapsUrl = `https://www.google.com/maps?q=${locationData.latitude},${locationData.longitude}`;
            window.open(mapsUrl, '_blank');
            this.notification.add("Opening location in Google Maps...", { type: "info" });
            return;
        }
        
        // Build the address string from available fields
        let addressParts = [];
        if (locationData.address1) addressParts.push(locationData.address1);
        if (locationData.address2) addressParts.push(locationData.address2);
        if (locationData.city) addressParts.push(locationData.city);
        if (locationData.state) addressParts.push(locationData.state);
        if (locationData.pincode) addressParts.push(locationData.pincode);
        if (locationData.country) addressParts.push(locationData.country);
        
        if (addressParts.length > 0) {
            const addressString = addressParts.join(', ');
            const encodedAddress = encodeURIComponent(addressString);
            const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodedAddress}`;
            window.open(mapsUrl, '_blank');
            this.notification.add("Opening location in Google Maps...", { type: "info" });
        } else {
            this.notification.add("No location data available", { type: "warning" });
        }
    }

    async _importCompany(company, type) {
        if (type === 'contact') {
            await this.orm.create("res.partner", [{
                name: company.name,
                function: company.type,
                comment: `Imported from BizVibe search. Revenue: ${company.revenue}`,
                city: company.location
            }]);
            this.notification.add(`${company.name} added to Contacts!`, { type: "success" });
        } else if (type === 'lead') {
            await this.orm.create("crm.lead", [{
                name: `Opportunity with ${company.name}`,
                partner_name: company.name,
                description: `BizVibe Insight: ${company.description}`,
                probability: 20
            }]);
            this.notification.add(`Lead created for ${company.name}!`, { type: "success" });
        }
    }

   _setProfileTab(tab) {
    this.state.profileActiveTab = tab;
}

    _getProfileScore(profile) {
    if (!profile) return 0;
    
    // PRIORITIZE risk_score over profile_completeness
    if (profile.risk_score !== undefined && profile.risk_score !== null) {
        return this._convertRiskScoreToPercentage(profile.risk_score);
    }
    
    // Fallback to profile_completeness if risk_score not available
    if (profile.profile_completeness) {
        return parseInt(profile.profile_completeness) || 0;
    }
    
    return 0;
}
     _convertRiskScoreToPercentage(riskScore) {
    const score = parseFloat(riskScore);
    if (isNaN(score)) return 0;
    
    let percentage = 0;
    
    if (score <= 2.0) {
        // Low Risk: 0.0 = 100%, 2.0 = 60%
        percentage = 100 - ((score / 2.0) * 40);
    } 
    else if (score <= 4.0) {
        // Medium Risk: 2.1 = 59%, 4.0 = 30%
        percentage = 60 - (((score - 2.0) / 2.0) * 30);
    }
    else {
        // High Risk: 4.1 = 29%, 5.0 = 0%
        percentage = 30 - (((score - 4.0) / 1.0) * 30);
    }
    
    // Clamp between 0 and 100 and round to nearest integer
    return Math.max(0, Math.min(100, Math.round(percentage)));
}

// Get color based on risk score ranges
_getRiskScoreColor(riskScore) {
    const score = parseFloat(riskScore);
    if (isNaN(score)) return 'secondary';
    
    if (score <= 2.0) return 'success';      // Green - Low Risk
    if (score <= 4.0) return 'warning';      // Yellow - Medium Risk
    return 'danger';                          // Red - High Risk
}

// Get risk level label based on score ranges
_getRiskLevelLabel(riskScore) {
    const score = parseFloat(riskScore);
    if (isNaN(score)) return 'Unknown';
    
    if (score <= 2.0) return 'Low Risk';
    if (score <= 4.0) return 'Medium Risk';
    return 'High Risk';
}

// Get score color for the gauge (based on percentage)
_getScoreColor(score) {
    if (score >= 60) return 'success';      // Green - Low Risk
    if (score >= 30) return 'warning';      // Yellow - Medium Risk
    return 'danger';                        // Red - High Risk
}

   // _getScoreColor(score) {
   //     if (score >= 75) return 'success';
   //     if (score >= 50) return 'warning';
   //     return 'danger';
   // }

    _getScoreStrokeDasharray(score) {
        const circumference = 2 * Math.PI * 54; // radius = 54
        const offset = circumference - (score / 100) * circumference;
        return `${circumference} ${circumference}`;
    }

    _getScoreStrokeDashoffset(score) {
        const circumference = 2 * Math.PI * 54;
        return circumference - (score / 100) * circumference;
    }

    _getSocialIcon(socialType) {
        const icons = {
            facebook: "fa-facebook",
            linkedin: "fa-linkedin",
            twitter: "fa-twitter",
            youtube: "fa-youtube",
            instagram: "fa-instagram"
        };
        return icons[socialType] || "fa-link";
    }

     // Get initials from name for avatar
    _getInitials(name) {
        if (!name) return '?';
        const parts = name.split(' ');
        if (parts.length >= 2) {
            return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
        }
        return name.substring(0, 2).toUpperCase();
    }

    // Simple markdown renderer for AI Overview
    _renderMarkdown(text) {
        if (!text) return '';

        let html = text;

        // Convert **bold** to <strong> with dark color
        html = html.replace(/\*\*([^\*]+)\*\*/g, '<strong style="color: #1e293b; font-weight: 600;">$1</strong>');

        // Convert line breaks to <br> and maintain paragraphs
        html = html.split('\n\n').map(para => {
            // Within paragraphs, convert single newlines to <br>
            const lines = para.split('\n').join('<br>');
            return `<p style="margin-bottom: 1rem; color: #334155; line-height: 1.8;">${lines}</p>`;
        }).join('');

        return html;
    }
}

BizVibeSmartSearch.template = "bizvibe_smart_ai_smart_search";

registry.category("actions").add("spendedge_smart_action", BizVibeSmartSearch);
//registry.category("actions").add("bizvibe_smart_action", BizVibeSmartSearch);
//registry.category("actions").add("bizvibe_smart_search", BizVibeSmartSearch);