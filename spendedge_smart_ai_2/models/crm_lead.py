from odoo import api, fields, models, _
import random

class CrmLead(models.Model):
    _inherit = 'crm.lead'

    def action_bizvibe_enrich_lead(self):
        """Mock Enrichment Logic for Leads"""
        for record in self:
            # Mock API response
            lead_name = record.name or "New Lead"
            
            # Simulated data
            mock_data = {
                'score': random.randint(50, 99),
                'probability': random.randint(10, 80),
                'notes': f"BizVibe Insight: High intent signal detected for {lead_name}."
            }

            vals = {}
            if not record.description:
                vals['description'] = mock_data['notes']
            else:
                vals['description'] = record.description + "\n\n" + mock_data['notes']
            
            # Update probability if lower than AI prediction
            if record.probability < mock_data['probability']:
                vals['probability'] = mock_data['probability']
            
            if vals:
                record.write(vals)

        return {
            'type': 'ir.actions.client',
            'tag': 'bizvibe_smart_search',
            'target': 'current',
            'name': 'BizVibe Intelligence',
            'params': {
                'default_search_query': self.name,
            }
        }
