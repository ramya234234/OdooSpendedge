{
    'name': 'SpendEdge Smart AI',
    'version': '19.0.1.0.0',
    'category': 'Sales/CRM',
    'author': 'Infiniti Research',
    'summary': 'AI powered CRM Enhancement',
    'depends': ['base', 'crm', 'mail'],
    'data': [
        'security/ir.model.access.csv',
        'views/menu_views.xml',
        ],
    'assets': {
        'web.assets_backend': [
            'spendedge_smart_ai_2/static/src/css/login_page.css',
            'spendedge_smart_ai_2/static/src/js/spendedge_iframe.js',
            'spendedge_smart_ai_2/static/src/xml/login_page.xml',
            'spendedge_smart_ai_2/static/src/xml/spendedge_iframe.xml',
        ],
    },
    'installable': True,
    'application': True,
    'auto_install': False,
    'license': 'LGPL-3'
}