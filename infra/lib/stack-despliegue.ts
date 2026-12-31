import { Aws, CfnOutput, Stack, type StackProps } from "aws-cdk-lib";
import { FederatedPrincipal, OidcProviderNative, PolicyStatement, Role } from "aws-cdk-lib/aws-iam";
import { Construct } from "constructs";

const EMISOR = "token.actions.githubusercontent.com";

/**
 * Lo que GitHub manda en `sub` para la rama main de este repo. Los repos creados desde julio de
 * 2026 llevan los ids del dueño y del repo: sin ellos, AWS rechaza el token.
 * Se comprueba con `gh api repos/<dueño>/<repo>/actions/oidc/customization/sub`.
 */
export const SUB_DE_MAIN =
  "repo:Frandercc1234@117130322/intenta-romperlo@1518814772:ref:refs/heads/main";

/** La entrada de GitHub Actions a AWS, sin claves guardadas. */
export class StackDespliegue extends Stack {
  constructor(ambito: Construct, id: string, props: StackProps) {
    super(ambito, id, props);

    const proveedor = new OidcProviderNative(this, "GitHub", {
      url: `https://${EMISOR}`,
      clientIds: ["sts.amazonaws.com"],
    });
    const rol = new Role(this, "RolDespliegue", {
      assumedBy: new FederatedPrincipal(
        proveedor.oidcProviderArn,
        {
          StringEquals: {
            [`${EMISOR}:aud`]: "sts.amazonaws.com",
            [`${EMISOR}:sub`]: SUB_DE_MAIN,
          },
        },
        "sts:AssumeRoleWithWebIdentity",
      ),
    });
    // Solo los roles que crea `cdk bootstrap`.
    rol.addToPrincipalPolicy(
      new PolicyStatement({
        actions: ["sts:AssumeRole"],
        resources: [`arn:${Aws.PARTITION}:iam::${this.account}:role/cdk-*`],
      }),
    );

    new CfnOutput(this, "RolDespliegueArn", { value: rol.roleArn });
  }
}
