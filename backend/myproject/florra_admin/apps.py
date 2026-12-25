from django.apps import AppConfig


class FlorraAdminConfig(AppConfig):
    name = 'florra_admin'

    def ready(self):
        from . import signals  # noqa: F401
