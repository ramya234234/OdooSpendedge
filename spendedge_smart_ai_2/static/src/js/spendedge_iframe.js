/** @odoo-module **/
import { registry } from "@web/core/registry";
import { Component, onMounted, onWillUnmount, useRef, useState } from "@odoo/owl";
import { useService } from "@web/core/utils/hooks";

export class SpendEdgeIframe extends Component {
    static template = "spendedge_smart_ai_2.LoginPage";
    
    setup() {
        console.log("🚀 SpendEdgeIframe setup started");
        
        try {
            this.iframeRef = useRef("iframe");
            this.orm = useService("orm");
            this.notification = useService("notification");
            this.action = useService("action");
            
            // Get user service
            try {
                this.user = useService("user");
                console.log("✅ User service loaded, userId:", this.user.userId);
            } catch (e) {
                console.warn("User service not available, using fallback method");
                this.user = { userId: null };
                this.fetchCurrentUser();
            }
            
            // API Configuration
            this.API_CONFIG = {
                sellerDomainUrl: 'https://intspendedgedev.portal.infinian.team',
                authenticateUrl: 'https://intspendedgedev.portal.infinian.team/clientsso/sign-in/integration/authenticate.php'
            };
            
            // State
            this.state = useState({
                loading: false,
                isAuthenticated: false,
                email: '',
                errorMessage: '',
                url: "https://intspendedgedev.portal.infinian.team/clientsso/sign-in/integration/authenticate.php",
                userId: null,
                userEmail: null,
                userName: null,
                apiKey: null
            });
            
            // Bind methods
            this.handleIframeMessage = this.handleIframeMessage.bind(this);
            this.handleLogin = this.handleLogin.bind(this);
            this.logout = this.logout.bind(this);
            
            onMounted(() => {
                console.log("📦 Component mounted");
                this.checkAuthentication();
                window.addEventListener('message', this.handleIframeMessage);
            });
            
            onWillUnmount(() => {
                window.removeEventListener('message', this.handleIframeMessage);
            });
            
        } catch (error) {
            console.error("❌ Error in setup:", error);
        }
    }

    async fetchCurrentUser() {
        try {
            const users = await this.orm.searchRead('res.users', [], ['id', 'name', 'email'], { limit: 1 });
            if (users.length > 0) {
                this.user = { 
                    userId: users[0].id,
                    name: users[0].name,
                    email: users[0].email
                };
                console.log("✅ Fetched user via ORM:", this.user);
                
                // Store in localStorage for iframe access
                if (this.user.userId) {
                    localStorage.setItem('spendedge_user_id', this.user.userId.toString());
                }
                if (this.user.email) {
                    localStorage.setItem('spendedge_user_email', this.user.email);
                }
                if (this.user.name) {
                    localStorage.setItem('spendedge_user_name', this.user.name);
                }
            }
        } catch (error) {
            console.error("Failed to fetch user:", error);
        }
    }

    // ==================== API CALLS ====================
    
    async getAuthCode(email) {
        return new Promise((resolve, reject) => {
            const emailVal = btoa(unescape(encodeURIComponent(email.trim())));
            console.log('📞 API CALL: Getting auth code for email:', email);
            
            const requestOptions = {
                method: 'POST',
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: JSON.stringify({ "user_email": emailVal }),
                redirect: 'follow'
            };
            
            fetch(this.API_CONFIG.sellerDomainUrl + "/api/spendedge/services/getAuthCode", requestOptions)
                .then(async response => {
                    const text = await response.text();
                    console.log('Raw auth code response:', text);
                    
                    try {
                        const data = JSON.parse(text);
                        if (data.status == 1) {
                            console.log('✅ Auth code received');
                            resolve(data.data);
                        } else {
                            reject(new Error(data.message || 'Failed to get auth code'));
                        }
                    } catch (e) {
                        console.error('Failed to parse auth code response:', e);
                        reject(new Error('Invalid response from auth server'));
                    }
                })
                .catch(error => {
                    console.error('❌ Auth code error:', error);
                    reject(error);
                });
        });
    }
    
    async getAPIToken(authCode) {
        return new Promise((resolve, reject) => {
            console.log('📞 API CALL: Getting API token with auth code:', authCode);
            
            const url = this.API_CONFIG.sellerDomainUrl + "/api/spendedge/services/apitoken/" + encodeURIComponent(authCode);
            console.log('API Token URL:', url);
            
            fetch(url, {
                method: 'GET',
                headers: {
                    'Accept': 'application/json',
                    'Content-Type': 'application/json'
                },
                redirect: 'follow'
            })
            .then(async response => {
                const text = await response.text();
                console.log('Raw API token response:', text);
                
                if (!text || text.trim() === '') {
                    reject(new Error('Empty response from token API'));
                    return;
                }
                
                try {
                    const data = JSON.parse(text);
                    if (data.api_token) {
                        console.log('✅ API token received');
                        resolve(data.api_token);
                    } else if (data.token) {
                        console.log('✅ API token received (token field)');
                        resolve(data.token);
                    } else {
                        reject(new Error(data.message || data.error || 'Failed to get API token'));
                    }
                } catch (e) {
                    console.error('Failed to parse API token response:', e);
                    reject(new Error('Invalid JSON response from token API: ' + text.substring(0, 100)));
                }
            })
            .catch(error => {
                console.error('❌ API token error:', error);
                reject(error);
            });
        });
    }
    
    async makeApiCall(email) {
        try {
            console.log('Step 1: Getting auth code...');
            const authData = await this.getAuthCode(email);
            
            if (!authData || !authData.auth_code) {
                throw new Error('Failed to get auth code');
            }
            
            console.log('Auth code received:', authData.auth_code);
            
            console.log('Step 2: Getting API token...');
            const apiToken = await this.getAPIToken(authData.auth_code);
            
            if (!apiToken) {
                throw new Error('Failed to get API token');
            }
            
            console.log('✅ API token received');
            
            return {
                success: true,
                apiToken: apiToken,
                userId: authData.user_id,
                authCode: authData.auth_code
            };
        } catch (error) {
            console.error('Make API call error:', error);
            throw error;
        }
    }

    // ==================== AUTHENTICATION FUNCTIONS ====================
    
    async checkAuthentication() {
        try {
            const userEmail = localStorage.getItem('spendedge_user_email');
            const userId = localStorage.getItem('spendedge_user_id');
            const apiKey = localStorage.getItem('spendedge_api_key');
            const userName = localStorage.getItem('spendedge_user_name');
            
            // Also check Odoo user if localStorage is empty
            if (!userId && this.user && this.user.userId) {
                localStorage.setItem('spendedge_user_id', this.user.userId.toString());
                if (this.user.email) {
                    localStorage.setItem('spendedge_user_email', this.user.email);
                }
                if (this.user.name) {
                    localStorage.setItem('spendedge_user_name', this.user.name);
                }
            }
            
            const updatedUserId = localStorage.getItem('spendedge_user_id');
            const updatedUserEmail = localStorage.getItem('spendedge_user_email');
            const updatedApiKey = localStorage.getItem('spendedge_api_key');
            const updatedUserName = localStorage.getItem('spendedge_user_name');
            
            if (updatedUserEmail && updatedUserId && updatedApiKey) {
                console.log('✅ Existing session found - User ID:', updatedUserId);
                this.state.isAuthenticated = true;
                this.state.userId = parseInt(updatedUserId);
                this.state.userEmail = updatedUserEmail;
                this.state.userName = updatedUserName || updatedUserEmail;
                this.state.apiKey = updatedApiKey;
                
                this.buildIframeUrl();
                return true;
            } else {
                console.log('⚠️ No existing session');
                this.state.isAuthenticated = false;
                return false;
            }
        } catch (error) {
            console.error('Authentication check error:', error);
            this.state.isAuthenticated = false;
            return false;
        }
    }
    
    buildIframeUrl() {
        const email = localStorage.getItem('spendedge_user_email');
        const apiKey = localStorage.getItem('spendedge_api_key');
        const userId = localStorage.getItem('spendedge_user_id');
        const userName = localStorage.getItem('spendedge_user_name');
        
        if (email && apiKey && userId) {
            const url = new URL(this.API_CONFIG.authenticateUrl);
            url.searchParams.set('login_hint', email);
            url.searchParams.set('api_key', apiKey);
            url.searchParams.set('user_id', userId);
            url.searchParams.set('user_name', userName || email);
            url.searchParams.set('source', 'odoo');
            url.searchParams.set('timestamp', Date.now());
            
            this.state.url = url.toString();
            console.log('🔗 Iframe URL set with credentials (user_id from localStorage):', userId);
            console.log('🔗 Full URL:', this.state.url);
        } else {
            this.state.url = this.API_CONFIG.authenticateUrl;
            console.log('🔗 Iframe URL set (without credentials)');
        }
    }
    
    async handleLogin(ev) {
        ev.preventDefault();
        
        const email = this.state.email.trim();
        
        if (!email) {
            this.state.errorMessage = 'Please enter your email address';
            return;
        }
        
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            this.state.errorMessage = 'Please enter a valid email address';
            return;
        }
        
        this.state.loading = true;
        this.state.errorMessage = '';
        
        try {
            const fname = email.substring(0, email.indexOf("@"));
            const authUrl = this.API_CONFIG.sellerDomainUrl + '/clientsso_odo/authenticate.php/*?login_hint=' + email + 
                '&ppid=0055e000006QM2HAAW&fname=' + fname + 
                '&lname=&account=S&plan=&ptype=&cname=&cwebsite=&country=&organization_reference_id=&source_type=integration';
            
            window.open(authUrl, '_blank');
            
            const result = await this.makeApiCall(email);
            
            if (result.success) {
                localStorage.setItem('spendedge_user_email', email);
                localStorage.setItem('spendedge_user_id', result.userId.toString());
                localStorage.setItem('spendedge_api_key', result.apiToken);
                localStorage.setItem('spendedge_user_name', email);
                localStorage.setItem('spendedge_logged_in', 'true');
                
                this.state.isAuthenticated = true;
                this.state.userId = parseInt(result.userId);
                this.state.userEmail = email;
                this.state.userName = email;
                this.state.apiKey = result.apiToken;
                
                this.buildIframeUrl();
                
                this.displayNotification('Login successful! User ID: ' + result.userId, 'success');
                console.log('✅ Login successful. User ID:', result.userId);
            } else {
                this.state.errorMessage = result.message || 'Authentication failed';
            }
        } catch (error) {
            console.error('Login error:', error);
            this.state.errorMessage = error.message || 'Authentication failed. Please try again.';
        } finally {
            this.state.loading = false;
        }
    }
    
    logout() {
        localStorage.removeItem('spendedge_user_email');
        localStorage.removeItem('spendedge_user_id');
        localStorage.removeItem('spendedge_api_key');
        localStorage.removeItem('spendedge_user_name');
        localStorage.removeItem('spendedge_user_data');
        localStorage.removeItem('spendedge_logged_in');
        
        this.state.isAuthenticated = false;
        this.state.email = '';
        this.state.errorMessage = '';
        this.state.userId = null;
        this.state.userEmail = null;
        this.state.userName = null;
        this.state.apiKey = null;
        this.state.url = this.API_CONFIG.authenticateUrl;
        
        this.displayNotification('Logged out successfully', 'info');
    }
    
    displayNotification(message, type) {
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.innerHTML = `<i class="bi ${type === 'success' ? 'bi-check-circle' : type === 'error' ? 'bi-exclamation-circle' : 'bi-info-circle'}"></i><span>${message}</span>`;
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: white;
            border-left: 4px solid ${type === 'success' ? '#10b981' : type === 'error' ? '#ef4444' : '#3b82f6'};
            border-radius: 8px;
            padding: 12px 20px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            z-index: 10000;
            display: flex;
            align-items: center;
            gap: 12px;
            font-size: 14px;
            color: #1e293b;
            animation: slideInRight 0.3s ease;
            max-width: 350px;
        `;
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.style.animation = 'fadeOut 0.3s ease';
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }
    
    // ==================== IFRAME MESSAGE HANDLING ====================
    
    async handleIframeMessage(event) {
        console.log("📩 Received message:", event.data);
        
        // Handle credential requests from iframe
        if (event.data?.type === 'GET_CREDENTIALS') {
            const credentials = {
                email: localStorage.getItem('spendedge_user_email'),
                apiKey: localStorage.getItem('spendedge_api_key'),
                userId: localStorage.getItem('spendedge_user_id'),
                userName: localStorage.getItem('spendedge_user_name')
            };
            
            console.log("📤 Sending credentials to iframe:", credentials);
            
            if (event.source && credentials.email && credentials.userId) {
                event.source.postMessage({
                    type: 'CREDENTIALS_RESPONSE',
                    data: credentials,
                    messageId: event.data.messageId
                }, '*');
            }
        }
        
        // Handle export from home page
        else if (event.data?.type === 'EXPORT_FROM_HOME') {
            this.state.loading = true;
            try {
                await this.createLeadFromIframeExport(event.data.data);
                
                this.displayNotification("Export completed successfully!", 'success');
            } catch (error) {
                console.error("Export failed:", error);
                this.displayNotification("Export failed: " + (error.message || error), 'error');
            } finally {
                this.state.loading = false;
            }
        }
        
        // Handle supplier export
        else if (event.data?.type === 'EXPORT_SUPPLIER_TO_ODOO') {
            console.log("📦 Received supplier export:", event.data.data);
            this.state.loading = true;
            
            try {
                const { type, supplier } = event.data.data;
                
                if (type === 'lead') {
                    await this.createSupplierLead(supplier);
                } else if (type === 'contact') {
                    await this.createSupplierContact(supplier);
                } else if (type === 'batch') {
                    await this.createBatchSupplierRecords(event.data.data);
                }
                
                this.displayNotification(`Supplier ${type} created successfully!`, 'success');
            } catch (error) {
                console.error("❌ Supplier export failed:", error);
                this.displayNotification("Supplier export failed: " + (error.message || error), 'error');
            } finally {
                this.state.loading = false;
            }
        }
    }
    
    // ==================== HELPER METHODS FOR EXPORTS ====================
    
    async createSupplierLead(supplier) {
        try {
            console.log("📝 Creating supplier lead:", supplier);
            
            let userId = false;
            const storedUserId = localStorage.getItem('spendedge_user_id');
            if (storedUserId) {
                userId = parseInt(storedUserId);
            } else if (this.user && this.user.userId) {
                userId = this.user.userId;
            }
            
            console.log("Using user ID for lead creation:", userId);
            
            const formattedDescription = `
<div style="font-family: Arial, sans-serif;">
    <div style="background: linear-gradient(135deg, #2f719e 0%, #1e4b6e 100%); color: white; padding: 15px; border-radius: 8px 8px 0 0; margin-bottom: 20px;">
        <h2 style="margin: 0;">🏢 SUPPLIER INFORMATION</h2>
    </div>
    
    <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
        <tr><td style="padding: 10px; background: #f0f7ff; font-weight: bold;">Company Name:</td><td style="padding: 10px;">${this.escapeHtml(supplier.name || 'N/A')}</td></tr>
        <tr><td style="padding: 10px; background: #f0f7ff; font-weight: bold;">Website:</td><td style="padding: 10px;"><a href="https://${supplier.website}" target="_blank">${this.escapeHtml(supplier.website || 'N/A')}</a></td></tr>
        <tr><td style="padding: 10px; background: #f0f7ff; font-weight: bold;">Risk Level:</td><td style="padding: 10px;"><span style="background: ${this.getRiskColor(supplier.riskLevel)}; color: white; padding: 3px 8px; border-radius: 4px;">${this.escapeHtml(supplier.riskLevel?.toUpperCase() || 'N/A')}</span></td></tr>
        <tr><td style="padding: 10px; background: #f0f7ff; font-weight: bold;">Headquarters:</td><td style="padding: 10px;">${this.escapeHtml(supplier.headquarters || 'N/A')}</td></tr>
        <tr><td style="padding: 10px; background: #f0f7ff; font-weight: bold;">Email:</td><td style="padding: 10px;"><a href="mailto:${supplier.email}">${this.escapeHtml(supplier.email || 'N/A')}</a></td></tr>
        <tr><td style="padding: 10px; background: #f0f7ff; font-weight: bold;">Phone:</td><td style="padding: 10px;"><a href="tel:${supplier.phone}">${this.escapeHtml(supplier.phone || 'N/A')}</a></td></tr>
        <tr><td style="padding: 10px; background: #f0f7ff; font-weight: bold;">Verified:</td><td style="padding: 10px;">${supplier.verified ? '✅ Yes' : '❌ No'}</td></tr>
    </table>
</div>
            `;
            
            const leadVals = {
                'name': `Supplier: ${(supplier.name || 'Unknown').substring(0, 90)}`,
                'contact_name': supplier.name || '',
                'partner_name': supplier.name || '',
                'email_from': supplier.email || '',
                'phone': supplier.phone || '',
                'website': supplier.website ? `https://${supplier.website}` : '',
                'street': supplier.headquarters || '',
                'description': formattedDescription,
                'type': 'opportunity',
            };
            
            // Only add user_id if we have one
            if (userId) {
                leadVals['user_id'] = userId;
            }
            
            const leadId = await this.orm.create('crm.lead', [leadVals]);
            console.log("✅ Supplier lead created with ID:", leadId);
            
            // Show success and optionally open the form
            this.displayNotification(`Lead created with ID: ${leadId}`, 'success');
            
            return leadId;
        } catch (error) {
            console.error('❌ Error creating supplier lead:', error);
            throw new Error(`Failed to create lead: ${error.message || error}`);
        }
    }
    
    async createSupplierContact(supplier) {
        try {
            console.log("📝 Creating supplier contact:", supplier);
            
            let userId = false;
            const storedUserId = localStorage.getItem('spendedge_user_id');
            if (storedUserId) {
                userId = parseInt(storedUserId);
            } else if (this.user && this.user.userId) {
                userId = this.user.userId;
            }
            
            console.log("Using user ID for contact creation:", userId);
            
            const partnerVals = {
                'name': supplier.name || 'Unknown Supplier',
                'email': supplier.email || '',
                'phone': supplier.phone || '',
                'website': supplier.website ? `https://${supplier.website}` : '',
                'street': supplier.headquarters || '',
                'company_type': 'company',
                'is_company': true,
            };
            
            // Only add user_id if we have one
            if (userId) {
                partnerVals['user_id'] = userId;
            }
            
            const partnerId = await this.orm.create('res.partner', [partnerVals]);
            console.log("✅ Supplier contact created with ID:", partnerId);
            
            this.displayNotification(`Contact created with ID: ${partnerId}`, 'success');
            
            return partnerId;
        } catch (error) {
            console.error('❌ Error creating supplier contact:', error);
            throw new Error(`Failed to create contact: ${error.message || error}`);
        }
    }
    
    async createBatchSupplierRecords(exportData) {
        try {
            const { suppliers } = exportData;
            
            if (!suppliers || suppliers.length === 0) {
                throw new Error('No suppliers to export');
            }
            
            console.log(`📦 Creating ${suppliers.length} supplier records...`);
            
            const batchSize = 5;
            const results = [];
            
            for (let i = 0; i < suppliers.length; i += batchSize) {
                const batch = suppliers.slice(i, i + batchSize);
                const promises = batch.map(supplier => 
                    this.createSupplierLead(supplier).catch(e => {
                        console.error(`Failed to create lead for ${supplier.name}:`, e);
                        return null;
                    })
                );
                
                const batchResults = await Promise.all(promises);
                results.push(...batchResults.filter(r => r !== null));
                
                if (i + batchSize < suppliers.length) {
                    await new Promise(resolve => setTimeout(resolve, 1000));
                }
            }
            
            console.log(`✅ Created ${results.length} out of ${suppliers.length} supplier records`);
            this.displayNotification(`Created ${results.length} supplier records`, 'success');
            return results;
        } catch (error) {
            console.error('❌ Error in batch export:', error);
            throw error;
        }
    }
    
    async createLeadFromIframeExport(exportData) {
    try {
        const { searchTerm, aiOverview, reports } = exportData;
        
        let userId = false;
        const storedUserId = localStorage.getItem('spendedge_user_id');
        if (storedUserId) {
            userId = parseInt(storedUserId);
        } else if (this.user && this.user.userId) {
            userId = this.user.userId;
        }
        
        console.log("Using user ID for AI export lead creation:", userId);
        
        // Format AI Overview as HTML paragraphs
        const formattedAIOverview = aiOverview 
            ? aiOverview.split('. ').map(sentence => 
                `<p style="margin: 10px 0; line-height: 1.6;">${this.escapeHtml(sentence.trim())}${sentence.endsWith('.') ? '' : '.'}</p>`
              ).join('')
            : '<p>No AI overview available</p>';
        
        let reportsHTML = '<p><strong>No related reports found</strong></p>';
        if (reports && reports.length > 0) {
            reportsHTML = '<div style="margin-top: 15px;">' + 
                reports.map((report, index) => {
                    const title = this.escapeHtml(report?.title || 'Untitled Report');
                    const link = report?.link || '#';
                    return `
                        <div style="margin-bottom: 20px; padding: 10px; background: #f8f9fa; border-left: 3px solid #2f719e; border-radius: 4px;">
                            <div style="font-weight: bold; color: #2f719e; margin-bottom: 5px;">${index + 1}. ${title}</div>
                            <div style="margin: 8px 0;"><a href="${link}" target="_blank" style="color: #88b740; text-decoration: none;">🔗 Click here to view report</a></div>
                        </div>
                    `;
                }).join('<hr style="margin: 15px 0;">') + '</div>';
        }
        
        const internalNotes = `
<div style="font-family: Arial, sans-serif; max-width: 800px;">
    <div style="background: linear-gradient(135deg, #2f719e 0%, #1e4b6e 100%); color: white; padding: 15px; border-radius: 8px 8px 0 0; margin-bottom: 20px;">
        <h2 style="margin: 0;">🔍 SEARCH QUERY</h2>
        <p style="margin: 5px 0 0; font-size: 16px;">${this.escapeHtml(searchTerm || 'SpendEdge Export')}</p>
    </div>
    
    <div style="margin-bottom: 25px;">
        <h3 style="color: #2f719e; border-bottom: 2px solid #88b740; padding-bottom: 8px;">🤖 AI OVERVIEW</h3>
        <div style="background: #f0f7ff; padding: 15px; border-radius: 8px;">${formattedAIOverview}</div>
    </div>
    
    <div style="margin-bottom: 25px;">
        <h3 style="color: #2f719e; border-bottom: 2px solid #88b740; padding-bottom: 8px;">📊 RELATED REPORTS (${reports?.length || 0})</h3>
        ${reportsHTML}
    </div>
    
    <div style="margin-top: 20px; padding: 10px; background: #f0f7ff; border-radius: 8px; font-size: 12px; color: #666;">
        <i class="bi bi-clock"></i> Exported: ${new Date().toLocaleString()}
    </div>
</div>
        `;
        
        const leadVals = {
            'name': `${(searchTerm || `Lead from SpendEdge`).substring(0, 90)}`,
            'description': internalNotes,
            'type': 'opportunity',
        };
        
        // Try using 'description' field - if that fails, try 'description_html' or 'note'
        if (userId) {
            leadVals['user_id'] = userId;
        }
        
        let leadId;
        try {
            // First attempt with HTML in description
            leadId = await this.orm.create('crm.lead', [leadVals]);
        } catch (htmlError) {
            console.warn("HTML description failed, falling back to plain text:", htmlError);
            // Fallback to plain text if HTML is not supported
            const plainTextDescription = this.stripHtml(internalNotes);
            leadVals['description'] = plainTextDescription;
            leadId = await this.orm.create('crm.lead', [leadVals]);
        }
        
        console.log("✅ Lead created with ID:", leadId);
        this.displayNotification(`Lead created with ID: ${leadId}`, 'success');
        
        return leadId;
    } catch (error) {
        console.error('❌ Error creating lead:', error);
        throw new Error(`Failed to create lead: ${error.message || error}`);
    }
}

// Helper method to strip HTML tags for fallback
stripHtml(html) {
    const tmp = document.createElement('DIV');
    tmp.innerHTML = html;
    return tmp.textContent || tmp.innerText || '';
}

escapeHtml(str) {
    if (!str) return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
    
    getRiskColor(riskLevel) {
        const colors = {
            'low': '#10b981',
            'medium': '#f59e0b',
            'high': '#ef4444'
        };
        return colors[riskLevel?.toLowerCase()] || '#6b7280';
    }
}

// Register the action
registry.category("actions").add("spendedge_smart_ai_iframe_action", SpendEdgeIframe);