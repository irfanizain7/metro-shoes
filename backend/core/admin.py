from django.contrib import admin
from .models import Setting, ErrorLog

admin.site.register(Setting)
admin.site.register(ErrorLog)