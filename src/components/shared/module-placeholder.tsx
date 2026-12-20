import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function ModulePlaceholder({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>模块建设中</CardTitle>
          <CardDescription>
            当前已完成登录认证、服务端会话与角色权限菜单，该模块的业务功能将在后续步骤中实现。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            请从工作台或左侧导航继续体验其他模块。
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
