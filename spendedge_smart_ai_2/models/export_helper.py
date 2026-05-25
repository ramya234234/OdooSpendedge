# -*- coding: utf-8 -*-
from odoo import models, fields, api, _
import logging
import re

_logger = logging.getLogger(__name__)

class SpendEdgeExportHelper(models.Model):
    _name = 'spendedge.export.helper'
    _description = 'SpendEdge Export Helper'

    name = fields.Char(string='Name', default='Export Helper')
    
    @api.model
    def export_ai_to_channel(self, message):
        """Export AI content to Discuss channel with plain text formatting"""
        try:
            _logger.info("="*50)
            _logger.info("EXPORT TO CHANNEL CALLED - PLAIN TEXT VERSION")
            
            # Find or create the channel
            channel = self.env['discuss.channel'].search([
                ('name', '=', 'AI Exports')
            ], limit=1)
            
            if not channel:
                channel = self.env['discuss.channel'].create({
                    'name': 'AI Exports',
                    'channel_type': 'channel',
                    'description': 'Channel for AI-generated exports from SpendEdge'
                })
                _logger.info(f"✅ Created new channel: {channel.id}")
            
            # Strip HTML tags but preserve structure
            plain_text = self._html_to_plain_text(message)
            
            # Post the message as plain text
            message_id = channel.sudo().message_post(
                body=plain_text,
                message_type='comment',
                subtype_xmlid='mail.mt_comment',
                author_id=self.env.user.partner_id.id,
            )
            
            _logger.info(f"✅ Message posted successfully with ID: {message_id.id}")
            
            return {
                'success': True,
                'message': 'Exported to channel successfully',
                'channel_id': channel.id,
                'message_id': message_id.id,
            }
            
        except Exception as e:
            _logger.error("❌ ERROR: %s", str(e), exc_info=True)
            return {
                'success': False,
                'error': str(e),
            }
    
    @api.model
    def _html_to_plain_text(self, html):
        """Convert HTML to plain text with proper formatting"""
        try:
            text = html
            
            # Extract and preserve links
            def replace_link(match):
                link_text = match.group(1)
                link_url = match.group(2)
                return f"{link_text} -> {link_url}"
            
            # Replace <a> tags with text + URL
            text = re.sub(r'<a[^>]*href=["\']([^"\']*)["\'][^>]*>(.*?)</a>', r'\2 -> \1', text, flags=re.DOTALL)
            
            # Remove all other HTML tags
            text = re.sub(r'<[^>]+>', ' ', text)
            
            # Fix multiple spaces
            text = re.sub(r'\s+', ' ', text)
            
            # Add line breaks for headings
            text = text.replace('🔍 SEARCH QUERY', '\n\n🔍 SEARCH QUERY\n' + '='*50)
            text = text.replace('🤖 AI OVERVIEW', '\n\n🤖 AI OVERVIEW\n' + '-'*30)
            text = text.replace('📊 RELATED REPORTS', '\n\n📊 RELATED REPORTS\n' + '-'*30)
            
            # Format reports with numbers and indentation
            lines = text.split('\n')
            formatted_lines = []
            in_reports = False
            report_counter = 0
            
            for line in lines:
                if 'RELATED REPORTS' in line:
                    in_reports = True
                    formatted_lines.append(line)
                elif in_reports and 'Click here to view report' in line:
                    report_counter += 1
                    # This line will be replaced by our link formatting
                    continue
                elif in_reports and 'http' in line:
                    formatted_lines.append(f"   📎 Report {report_counter}: {line.strip()}")
                else:
                    formatted_lines.append(line)
            
            text = '\n'.join(formatted_lines)
            
            # Clean up extra spaces
            text = re.sub(r' +', ' ', text)
            text = re.sub(r'\n\s+\n', '\n\n', text)
            
            return text.strip()
            
        except Exception as e:
            _logger.error(f"Error converting HTML to text: {e}")
            return "Error formatting message"